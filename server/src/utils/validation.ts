import { isGeneratedAlias } from '../services/aliasService.js'
import type { Credentials, RegisterInput } from '../services/authService.js'
import { HttpError } from './httpError.js'

// Prosty, celowo niezbyt restrykcyjny wzór: coś@coś.domena, bez spacji
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const EMAIL_MAX_LENGTH = 254
export const PASSWORD_MIN_LENGTH = 8
// bcrypt bierze pod uwagę tylko pierwsze 72 bajty hasła
const PASSWORD_MAX_BYTES = 72

/** Reguły nowego hasła (rejestracja i zmiana w profilu); null, gdy hasło jest w porządku */
export function passwordProblem(password: string): string | null {
  if (password.length < PASSWORD_MIN_LENGTH) {
    return `Hasło musi mieć co najmniej ${PASSWORD_MIN_LENGTH} znaków`
  }
  if (Buffer.byteLength(password, 'utf8') > PASSWORD_MAX_BYTES) {
    return 'Hasło jest za długie (maksymalnie 72 znaki)'
  }
  return null
}

/**
 * Sprawdza e-mail i hasło z body (ADR-008, ADR-009). E-mail przycinamy i zamieniamy na małe
 * litery, hasła nie zmieniamy. Przy błędach rzuca 400 z polami do wyświetlenia pod formularzem.
 */
export function parseCredentials(
  body: unknown,
  options: { checkPasswordRules: boolean }
): Credentials {
  const data = (typeof body === 'object' && body !== null ? body : {}) as Record<string, unknown>
  const fields: Record<string, string> = {}

  const email = typeof data.email === 'string' ? data.email.trim().toLowerCase() : ''
  if (!email) {
    fields.email = 'Podaj adres e-mail'
  } else if (email.length > EMAIL_MAX_LENGTH || !EMAIL_PATTERN.test(email)) {
    fields.email = 'Podaj poprawny adres e-mail'
  }

  const password = typeof data.password === 'string' ? data.password : ''
  if (!password) {
    fields.password = 'Podaj hasło'
  } else if (options.checkPasswordRules) {
    const problem = passwordProblem(password)
    if (problem) fields.password = problem
  }

  if (Object.keys(fields).length > 0) {
    throw new HttpError(400, 'Popraw zaznaczone pola', fields)
  }

  return { email, password }
}

/**
 * Dane rejestracji: e-mail i hasło jak wyżej oraz opcjonalny alias wylosowany w formularzu.
 * Alias musi mieć format z generatora (ADR-007), więc nie da się wpisać własnego tekstu.
 */
export function parseRegistration(body: unknown): RegisterInput {
  const data = (typeof body === 'object' && body !== null ? body : {}) as Record<string, unknown>
  let fields: Record<string, string> = {}
  let credentials: Credentials | null = null
  try {
    credentials = parseCredentials(body, { checkPasswordRules: true })
  } catch (error) {
    if (!(error instanceof HttpError) || !error.fields) throw error
    fields = { ...error.fields }
  }

  const rawAlias = data.alias
  let alias: string | undefined
  if (rawAlias !== undefined && rawAlias !== null && rawAlias !== '') {
    if (typeof rawAlias !== 'string' || !isGeneratedAlias(rawAlias)) {
      fields.alias = 'Niepoprawny alias. Wylosuj nowy.'
    } else {
      alias = rawAlias
    }
  }

  if (Object.keys(fields).length > 0 || !credentials) {
    throw new HttpError(400, 'Popraw zaznaczone pola', fields)
  }

  return alias ? { ...credentials, alias } : credentials
}
