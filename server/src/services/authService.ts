import { compare, hash, hashSync } from 'bcryptjs'
import jwt from 'jsonwebtoken'
import { Prisma } from '../generated/prisma/client.js'
import { config } from '../config.js'
import prisma from '../prisma.js'
import { HttpError } from '../utils/httpError.js'
import { generateUniqueAlias } from './aliasService.js'

export const BCRYPT_COST = 10

/** Dane zalogowanego o sobie. Jedyne miejsce, w którym zwracamy e-mail (ADR-007). */
export const currentUserSelect = {
  id: true,
  alias: true,
  email: true,
} satisfies Prisma.UserSelect

export type CurrentUser = Prisma.UserGetPayload<{ select: typeof currentUserSelect }>

// Porównujemy hasło także wtedy, gdy konta nie ma, żeby czas odpowiedzi nie zdradzał,
// czy e-mail jest zarejestrowany.
const DUMMY_PASSWORD_HASH = hashSync('secretgoals-dummy-password', BCRYPT_COST)

export interface Credentials {
  email: string
  password: string
}

export interface RegisterInput extends Credentials {
  /** Alias wylosowany w formularzu (GET /api/auth/alias). Bez niego serwer losuje sam. */
  alias?: string
}

export const ALIAS_TAKEN_ERROR = () =>
  new HttpError(409, 'Ten alias jest już zajęty', {
    alias: 'Ktoś właśnie zajął ten alias. Wylosuj inny.',
  })

export async function registerUser({
  email,
  password,
  alias: chosenAlias,
}: RegisterInput): Promise<CurrentUser> {
  const existing = await prisma.user.findUnique({ where: { email }, select: { id: true } })
  if (existing) {
    throw new HttpError(409, 'Konto z tym adresem e-mail już istnieje', {
      email: 'Ten adres e-mail jest już zajęty',
    })
  }

  if (chosenAlias) {
    const aliasTaken = await prisma.user.findUnique({
      where: { alias: chosenAlias },
      select: { id: true },
    })
    if (aliasTaken) throw ALIAS_TAKEN_ERROR()
  }

  const passwordHash = await hash(password, BCRYPT_COST)

  // Wybrany alias próbujemy zapisać raz; losowy losujemy ponownie przy kolizji
  const attempts = chosenAlias ? 1 : 3
  for (let attempt = 0; attempt < attempts; attempt++) {
    const alias = chosenAlias ?? (await generateUniqueAlias())
    try {
      return await prisma.user.create({
        data: { email, passwordHash, alias },
        select: currentUserSelect,
      })
    } catch (error) {
      if (!isUniqueConstraintError(error)) throw error
      // Prisma 7 z adapterem nie podaje meta.target, więc nie wiemy, które pole się powtórzyło.
      // Sprawdzamy w bazie: jeśli e-mail jest już zajęty, ktoś zarejestrował go w tym samym momencie.
      const emailTaken = await prisma.user.findUnique({ where: { email }, select: { id: true } })
      if (emailTaken) {
        throw new HttpError(409, 'Konto z tym adresem e-mail już istnieje', {
          email: 'Ten adres e-mail jest już zajęty',
        })
      }
      // Kolizja aliasu: wybrany ktoś zajął w tym samym momencie, losowy losujemy jeszcze raz
      if (chosenAlias) throw ALIAS_TAKEN_ERROR()
    }
  }
  throw new Error('Nie udało się utworzyć konta z unikalnym aliasem')
}

export type LoginFailureReason = 'user_not_found' | 'invalid_password' | 'no_password'

export type VerifyCredentialsResult =
  { ok: true; user: CurrentUser } | { ok: false; reason: LoginFailureReason }

/** Zwraca użytkownika, gdy e-mail i hasło pasują, albo powód odrzucenia (do logów serwera). */
export async function verifyCredentials({
  email,
  password,
}: Credentials): Promise<VerifyCredentialsResult> {
  const user = await prisma.user.findUnique({
    where: { email },
    select: { ...currentUserSelect, passwordHash: true },
  })

  const passwordMatches = await compare(password, user?.passwordHash ?? DUMMY_PASSWORD_HASH)
  if (!user) return { ok: false, reason: 'user_not_found' }
  if (!user.passwordHash) return { ok: false, reason: 'no_password' }
  if (!passwordMatches) return { ok: false, reason: 'invalid_password' }

  return { ok: true, user: { id: user.id, alias: user.alias, email: user.email } }
}

export function findCurrentUser(userId: string): Promise<CurrentUser | null> {
  return prisma.user.findUnique({ where: { id: userId }, select: currentUserSelect })
}

export function signAuthToken(userId: string): string {
  return jwt.sign({}, config.jwtSecret, {
    subject: userId,
    expiresIn: Math.floor(config.authTokenMaxAgeMs / 1000),
    algorithm: 'HS256',
  })
}

/** Zwraca id użytkownika z poprawnego tokenu albo null (zły podpis, wygasł, zły format). */
export function verifyAuthToken(token: string): string | null {
  try {
    const payload = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] })
    if (typeof payload === 'string' || typeof payload.sub !== 'string') return null
    return payload.sub
  } catch {
    return null
  }
}

export function isUniqueConstraintError(
  error: unknown
): error is Prisma.PrismaClientKnownRequestError {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002'
}
