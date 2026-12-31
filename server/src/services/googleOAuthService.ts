import { createHash, randomBytes } from 'node:crypto'
import { Prisma } from '../generated/prisma/client.js'
import prisma from '../prisma.js'
import { generateUniqueAlias } from './aliasService.js'
import type { CurrentUser } from './authService.js'

/**
 * Logowanie i rejestracja przez Google (ADR-016, OpenID Connect, Authorization Code + PKCE).
 *
 * Funkcja jest opcjonalna: bez GOOGLE_CLIENT_ID i GOOGLE_CLIENT_SECRET serwer działa normalnie,
 * /api/auth/providers zwraca { google: false }, a frontend pokazuje przycisk z informacją,
 * że logowanie przez Google jest chwilowo niedostępne.
 */

const AUTHORIZATION_ENDPOINT = 'https://accounts.google.com/o/oauth2/v2/auth'
const TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token'
const GOOGLE_ISSUERS = ['https://accounts.google.com', 'accounts.google.com']
/** Lokalnie callback idzie przez proxy Vite, więc ciasteczka zostają w jednej domenie. */
const DEFAULT_REDIRECT_URI = 'http://localhost:5173/api/auth/google/callback'
const TOKEN_TIMEOUT_MS = 10_000

export const GOOGLE_PROVIDER = 'google'

export interface GoogleOAuthConfig {
  clientId: string
  clientSecret: string
  redirectUri: string
}

/** Dane, które bierzemy od Google: tylko identyfikator i e-mail (minimalny zakres, ADR-016). */
export interface GoogleProfile {
  sub: string
  email: string | null
  emailVerified: boolean
}

/**
 * Czyta konfigurację przy każdym wywołaniu (a nie raz przy starcie), żeby testy mogły ją
 * włączać i wyłączać. Zwraca null, gdy Google nie jest skonfigurowany.
 */
export function getGoogleOAuthConfig(): GoogleOAuthConfig | null {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim()
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim()
  if (!clientId || !clientSecret) return null
  return {
    clientId,
    clientSecret,
    redirectUri: process.env.GOOGLE_REDIRECT_URI?.trim() || DEFAULT_REDIRECT_URI,
  }
}

export function isGoogleOAuthEnabled(): boolean {
  return getGoogleOAuthConfig() !== null
}

/** Losowy `state` (ochrona przed CSRF) i para PKCE (code_verifier + code_challenge S256). */
export function createAuthorizationRequest() {
  const state = randomBytes(24).toString('base64url')
  const codeVerifier = randomBytes(48).toString('base64url')
  const codeChallenge = createHash('sha256').update(codeVerifier).digest('base64url')
  return { state, codeVerifier, codeChallenge }
}

export function buildAuthorizationUrl(
  config: GoogleOAuthConfig,
  state: string,
  codeChallenge: string
): string {
  const params = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: config.redirectUri,
    response_type: 'code',
    scope: 'openid email',
    state,
    code_challenge: codeChallenge,
    code_challenge_method: 'S256',
    prompt: 'select_account',
  })
  return `${AUTHORIZATION_ENDPOINT}?${params.toString()}`
}

/**
 * Wymienia kod z Google na id_token i zwraca profil. Token dostajemy bezpośrednio z
 * oauth2.googleapis.com po TLS, więc zgodnie z OpenID Connect Core (3.1.3.7) nie musimy
 * weryfikować jego podpisu; sprawdzamy wydawcę, odbiorcę i ważność.
 */
export async function exchangeCodeForProfile(
  config: GoogleOAuthConfig,
  code: string,
  codeVerifier: string,
  fetchImpl: typeof fetch = fetch
): Promise<GoogleProfile> {
  const response = await fetchImpl(TOKEN_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: config.clientId,
      client_secret: config.clientSecret,
      redirect_uri: config.redirectUri,
      grant_type: 'authorization_code',
      code_verifier: codeVerifier,
    }),
    signal: AbortSignal.timeout(TOKEN_TIMEOUT_MS),
  })

  if (!response.ok) {
    throw new Error(`Google odrzucił wymianę kodu (HTTP ${response.status})`)
  }

  const body = (await response.json()) as { id_token?: unknown }
  if (typeof body.id_token !== 'string') {
    throw new Error('Google nie zwrócił id_token')
  }
  return parseIdToken(body.id_token, config.clientId)
}

/** Dekoduje payload id_token i sprawdza iss, aud i exp. */
export function parseIdToken(idToken: string, clientId: string, now = Date.now()): GoogleProfile {
  const parts = idToken.split('.')
  if (parts.length !== 3) throw new Error('Niepoprawny format id_token')

  let decoded: unknown
  try {
    decoded = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'))
  } catch {
    throw new Error('Niepoprawny payload id_token')
  }
  if (typeof decoded !== 'object' || decoded === null) {
    throw new Error('Niepoprawny payload id_token')
  }
  const payload = decoded as Record<string, unknown>

  if (typeof payload.iss !== 'string' || !GOOGLE_ISSUERS.includes(payload.iss)) {
    throw new Error('Niepoprawny wydawca id_token')
  }
  const audience = payload.aud
  const audOk = Array.isArray(audience) ? audience.includes(clientId) : audience === clientId
  if (!audOk) throw new Error('id_token wystawiony dla innej aplikacji')
  if (typeof payload.exp !== 'number' || payload.exp * 1000 < now) {
    throw new Error('id_token wygasł')
  }
  if (typeof payload.sub !== 'string' || payload.sub.length === 0) {
    throw new Error('id_token bez identyfikatora użytkownika')
  }

  const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : null
  const emailVerified = payload.email_verified === true || payload.email_verified === 'true'
  return { sub: payload.sub, email: email || null, emailVerified }
}

const currentUserSelect = { id: true, alias: true, email: true } satisfies Prisma.UserSelect

/**
 * Znajduje konto powiązane z Google albo je tworzy (ADR-016):
 * 1. jest AuthAccount (google, sub) → to konto,
 * 2. Google potwierdził e-mail, który ma już konto → dopinamy AuthAccount do tego konta,
 * 3. w przeciwnym razie nowe konto bez hasła, z aliasem z formularza (jeśli wolny) albo losowym.
 * Niepotwierdzonego e-maila nie zapisujemy, żeby nikt nie zajął cudzego adresu.
 */
export async function findOrCreateGoogleUser(
  profile: GoogleProfile,
  preferredAlias?: string
): Promise<{ user: CurrentUser; created: boolean }> {
  const linked = await prisma.authAccount.findUnique({
    where: {
      provider_providerUserId: { provider: GOOGLE_PROVIDER, providerUserId: profile.sub },
    },
    select: { user: { select: currentUserSelect } },
  })
  if (linked) return { user: linked.user, created: false }

  const verifiedEmail = profile.emailVerified ? profile.email : null

  if (verifiedEmail) {
    const existing = await prisma.user.findUnique({
      where: { email: verifiedEmail },
      select: currentUserSelect,
    })
    if (existing) {
      await prisma.authAccount.create({
        data: { userId: existing.id, provider: GOOGLE_PROVIDER, providerUserId: profile.sub },
      })
      return { user: existing, created: false }
    }
  }

  for (let attempt = 0; attempt < 3; attempt++) {
    const alias =
      attempt === 0 && preferredAlias && (await isAliasFree(preferredAlias))
        ? preferredAlias
        : await generateUniqueAlias()
    try {
      const user = await prisma.user.create({
        data: {
          email: verifiedEmail,
          alias,
          authAccounts: {
            create: { provider: GOOGLE_PROVIDER, providerUserId: profile.sub },
          },
        },
        select: currentUserSelect,
      })
      return { user, created: true }
    } catch (error) {
      const isUnique =
        error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002'
      if (!isUnique) throw error
      // Równoległe logowanie tym samym kontem Google: drugie żądanie bierze już utworzone konto
      const raced = await prisma.authAccount.findUnique({
        where: {
          provider_providerUserId: { provider: GOOGLE_PROVIDER, providerUserId: profile.sub },
        },
        select: { user: { select: currentUserSelect } },
      })
      if (raced) return { user: raced.user, created: false }
    }
  }
  throw new Error('Nie udało się utworzyć konta Google z unikalnym aliasem')
}

async function isAliasFree(alias: string): Promise<boolean> {
  const taken = await prisma.user.findUnique({ where: { alias }, select: { id: true } })
  return !taken
}
