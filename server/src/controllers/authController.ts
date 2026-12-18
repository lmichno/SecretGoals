import type { Request, Response } from 'express'
import { getAuthUserId } from '../middleware/requireAuth.js'
import { generateUniqueAlias } from '../services/aliasService.js'
import * as authService from '../services/authService.js'
import { AUTH_COOKIE_NAME, clearAuthCookie, setAuthCookie } from '../utils/authCookie.js'
import { HttpError } from '../utils/httpError.js'
import { parseCredentials, parseRegistration } from '../utils/validation.js'

/**
 * GET /api/auth/alias: losuje wolny alias do podglądu w formularzu rejestracji.
 * Nie rezerwuje go; zajętość sprawdzamy jeszcze raz przy rejestracji.
 */
export async function suggestAlias(_req: Request, res: Response) {
  res.set('Cache-Control', 'no-store')
  res.json({ alias: await generateUniqueAlias() })
}

/** POST /api/auth/register: tworzy konto z aliasem wybranym w formularzu i od razu loguje (US01) */
export async function register(req: Request, res: Response) {
  const input = parseRegistration(req.body)
  const user = await authService.registerUser(input)

  req.userId = user.id
  req.log = req.log.child({ userId: user.id })
  req.log.info({ event: 'auth.register' }, 'user registered')

  setAuthCookie(res, authService.signAuthToken(user.id))
  res.status(201).json(user)
}

/** POST /api/auth/login */
export async function login(req: Request, res: Response) {
  // Przy logowaniu nie sprawdzamy reguł hasła, tylko czy pasuje
  const credentials = parseCredentials(req.body, { checkPasswordRules: false })
  const result = await authService.verifyCredentials(credentials)
  if (!result.ok) {
    req.log.warn({ event: 'auth.login.failed', reason: result.reason }, 'login failed')
    // Ten sam komunikat dla złego e-maila i hasła (ADR-008)
    throw new HttpError(401, 'Nieprawidłowy e-mail lub hasło')
  }

  req.userId = result.user.id
  req.log = req.log.child({ userId: result.user.id })
  req.log.info({ event: 'auth.login.succeeded' }, 'login succeeded')

  setAuthCookie(res, authService.signAuthToken(result.user.id))
  res.json(result.user)
}

/** POST /api/auth/logout */
export async function logout(req: Request, res: Response) {
  const cookies = req.cookies as Record<string, unknown> | undefined
  const token = cookies?.[AUTH_COOKIE_NAME]
  const userId = typeof token === 'string' ? authService.verifyAuthToken(token) : null
  if (userId) {
    req.userId = userId
    req.log = req.log.child({ userId })
  }
  req.log.info({ event: 'auth.logout' }, 'user logged out')

  clearAuthCookie(res)
  res.status(204).end()
}

/** GET /api/auth/me: dane zalogowanego o sobie (jedyne miejsce z e-mailem) */
export async function me(req: Request, res: Response) {
  const user = await authService.findCurrentUser(getAuthUserId(req))
  if (!user) {
    // Token poprawny, ale konto zostało usunięte
    clearAuthCookie(res)
    throw new HttpError(401, 'Musisz się zalogować')
  }

  res.json(user)
}
