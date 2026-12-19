import type { CookieOptions, Request, Response } from 'express'
import { config } from '../config.js'
import { isGeneratedAlias } from '../services/aliasService.js'
import * as authService from '../services/authService.js'
import {
  buildAuthorizationUrl,
  createAuthorizationRequest,
  exchangeCodeForProfile,
  findOrCreateGoogleUser,
  getGoogleOAuthConfig,
  isGoogleOAuthEnabled,
} from '../services/googleOAuthService.js'
import { setAuthCookie } from '../utils/authCookie.js'

/** Krótkotrwałe ciasteczko z `state`, `code_verifier` i aliasem z formularza (tylko na czas logowania). */
export const OAUTH_COOKIE_NAME = 'sg_oauth_google'
const OAUTH_COOKIE_MAX_AGE_MS = 10 * 60 * 1000

const oauthCookieOptions: CookieOptions = {
  httpOnly: true,
  // lax: ciasteczko wraca przy przekierowaniu GET z accounts.google.com
  sameSite: 'lax',
  secure: config.isProduction,
  path: '/api/auth/google',
}

/** Dokąd wracamy po logowaniu. Ścieżki względne, bo callback przychodzi przez domenę frontendu. */
const SUCCESS_REDIRECT = '/cele'
const FAILURE_REDIRECT = '/?google=blad'
const UNAVAILABLE_REDIRECT = '/?google=niedostepne'

interface OAuthCookie {
  state: string
  codeVerifier: string
  alias?: string
}

/** GET /api/auth/providers: które metody logowania są włączone (frontend pokazuje przycisk zawsze). */
export function providers(_req: Request, res: Response) {
  res.set('Cache-Control', 'no-store')
  res.json({ google: isGoogleOAuthEnabled() })
}

/**
 * GET /api/auth/google?alias=...: przekierowanie do Google (ADR-016).
 * Bez konfiguracji nie rzucamy błędu, tylko wracamy na ekran logowania z informacją.
 */
export function startGoogleAuth(req: Request, res: Response) {
  const googleConfig = getGoogleOAuthConfig()
  if (!googleConfig) {
    req.log.info({ event: 'auth.google.unavailable' }, 'google oauth not configured')
    res.redirect(302, UNAVAILABLE_REDIRECT)
    return
  }

  const { state, codeVerifier, codeChallenge } = createAuthorizationRequest()
  const rawAlias = typeof req.query.alias === 'string' ? req.query.alias : undefined
  const cookie: OAuthCookie = {
    state,
    codeVerifier,
    ...(rawAlias && isGeneratedAlias(rawAlias) ? { alias: rawAlias } : {}),
  }

  res.cookie(OAUTH_COOKIE_NAME, Buffer.from(JSON.stringify(cookie)).toString('base64url'), {
    ...oauthCookieOptions,
    maxAge: OAUTH_COOKIE_MAX_AGE_MS,
  })
  res.redirect(302, buildAuthorizationUrl(googleConfig, state, codeChallenge))
}

/** GET /api/auth/google/callback: powrót od Google, nasze ciasteczko JWT i przekierowanie do aplikacji. */
export async function googleCallback(req: Request, res: Response) {
  const stored = readOAuthCookie(req)
  res.clearCookie(OAUTH_COOKIE_NAME, oauthCookieOptions)

  const googleConfig = getGoogleOAuthConfig()
  if (!googleConfig) {
    res.redirect(302, UNAVAILABLE_REDIRECT)
    return
  }

  const { code, state, error } = req.query
  if (typeof error === 'string') {
    // Np. access_denied, gdy użytkownik anulował wybór konta
    req.log.info({ event: 'auth.google.cancelled', reason: error }, 'google login cancelled')
    res.redirect(302, FAILURE_REDIRECT)
    return
  }
  if (!stored || typeof code !== 'string' || typeof state !== 'string' || state !== stored.state) {
    req.log.warn({ event: 'auth.google.invalid_state' }, 'google callback with invalid state')
    res.redirect(302, FAILURE_REDIRECT)
    return
  }

  try {
    const profile = await exchangeCodeForProfile(googleConfig, code, stored.codeVerifier)
    const { user, created } = await findOrCreateGoogleUser(profile, stored.alias)

    req.userId = user.id
    req.log = req.log.child({ userId: user.id })
    req.log.info(
      { event: created ? 'auth.google.register' : 'auth.google.login' },
      created ? 'user registered with google' : 'user logged in with google'
    )

    setAuthCookie(res, authService.signAuthToken(user.id))
    res.redirect(302, SUCCESS_REDIRECT)
  } catch (err) {
    req.log.warn({ event: 'auth.google.failed', err }, 'google login failed')
    res.redirect(302, FAILURE_REDIRECT)
  }
}

function readOAuthCookie(req: Request): OAuthCookie | null {
  const cookies = req.cookies as Record<string, unknown> | undefined
  const raw = cookies?.[OAUTH_COOKIE_NAME]
  if (typeof raw !== 'string') return null
  try {
    const parsed = JSON.parse(
      Buffer.from(raw, 'base64url').toString('utf8')
    ) as Partial<OAuthCookie>
    if (typeof parsed.state !== 'string' || typeof parsed.codeVerifier !== 'string') return null
    return {
      state: parsed.state,
      codeVerifier: parsed.codeVerifier,
      alias:
        typeof parsed.alias === 'string' && isGeneratedAlias(parsed.alias)
          ? parsed.alias
          : undefined,
    }
  } catch {
    return null
  }
}
