import type { Endpoint } from './endpoints.js'
import { OTHER_EMAIL } from './fixtures.js'
import type { FuzzResponse } from './target.js'

/** Ślady szczegółów technicznych, których klient nie może zobaczyć (ADR-006) */
const LEAK_PATTERNS: Record<string, RegExp> = {
  'hash hasła': /\$2[aby]\$\d\d\$/,
  'pole passwordHash': /passwordHash/,
  'ślad stosu': /\bat .+\.[jt]s:\d+/,
  'szczegóły bazy': /Prisma|invalid byte sequence|violates .+ constraint/,
}

export interface SentRequest {
  /** Czy żądanie miało poprawne ciasteczko sesji */
  validSession: boolean
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    return undefined
  }
}

/**
 * Ocenia odpowiedź na dowolne żądanie. Nie znamy poprawnego wyniku losowych danych, więc
 * sprawdzamy własności, które muszą zachodzić zawsze. Zwraca opis naruszenia albo null.
 */
export function findViolation(
  endpoint: Endpoint,
  sent: SentRequest,
  res: FuzzResponse
): string | null {
  if (res.status >= 500) return `${res.status}: ${res.logged ?? 'bez wpisu w logach'}`

  for (const [what, pattern] of Object.entries(LEAK_PATTERNS)) {
    if (pattern.test(res.text)) return `wyciek: ${what}`
  }
  if (res.text.includes(OTHER_EMAIL)) return 'wyciek: e-mail innego użytkownika'

  if (endpoint.needsAuth && !sent.validSession && res.status < 400) {
    return `dostęp bez sesji (${res.status})`
  }

  // 431 odsyła sam Node, zanim żądanie trafi do Expressa
  if (res.status === 431 || res.status === 204 || (res.status >= 300 && res.status < 400)) {
    return null
  }

  const json = parseJson(res.text)
  if (json === undefined) return `odpowiedź ${res.status} nie jest JSON-em`
  if (res.status >= 400) {
    const error = (json as { error?: unknown } | null)?.error
    if (typeof error !== 'string' || error === '') return `błąd ${res.status} bez pola error`
  }
  return null
}
