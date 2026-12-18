import { Prisma } from '../generated/prisma/client.js'
import { logger } from '../logger.js'
import { HttpError } from './httpError.js'

const DEFAULT_MAX_RETRIES = 2
const DEFAULT_DELAYS_MS = [100, 250] as const

/** Kody Prisma/PostgreSQL i błędy sieciowe oznaczające chwilową niedostępność bazy lub puli */
export const DB_UNAVAILABLE_CODES = new Set([
  'P1001',
  'P1002',
  'P2024',
  '08000',
  '08001',
  '08003',
  '08004',
  '08006',
  '08007',
  '08P01',
  '57P01',
  '57P02',
  '57P03',
  '53300',
  'ECONNREFUSED',
  'ECONNRESET',
  'ETIMEDOUT',
  'EHOSTUNREACH',
  'ENOTFOUND',
  'EPIPE',
])

/**
 * Podzbiór DB_UNAVAILABLE_CODES, przy którym zapytanie na pewno nie dotarło do bazy
 * (błąd nawiązania połączenia albo timeout puli), więc ponowienie nie zdubluje zapisu.
 * Zerwanie połączenia w trakcie (ECONNRESET, 57P01, 08006 itd.) mogło nastąpić już po COMMIT,
 * dlatego takie błędy od razu kończą się 503 bez ponawiania.
 */
export const DB_RETRY_SAFE_UNAVAILABLE_CODES = new Set([
  'P1001',
  'P2024',
  '08001',
  '08004',
  '57P03',
  '53300',
  'ECONNREFUSED',
  'EHOSTUNREACH',
  'ENOTFOUND',
])

/** Przejściowe konflikty transakcji PostgreSQL/Prisma bezpieczne do ponowienia po ROLLBACK */
export const DB_TRANSIENT_CONFLICT_CODES = new Set(['P2034', '40P01', '40001'])

/** Naruszenie unikalności: 409, ale ponowienie nie pomoże */
export const DB_UNIQUE_VIOLATION_CODES = new Set(['P2002', '23505'])

/** Kody konfliktów zapisu mapowane w errorHandler na 409 Conflict */
export const DB_CONFLICT_CODES = new Set([
  ...DB_TRANSIENT_CONFLICT_CODES,
  ...DB_UNIQUE_VIOLATION_CODES,
])

/** Kod Prisma oznaczający brak wymaganego rekordu (404 Not Found) */
export const DB_NOT_FOUND_CODES = new Set(['P2025'])

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

/**
 * Zbiera kody błędów z obiektu błędu oraz zagnieżdżonych przyczyn (Prisma 7 + @prisma/adapter-pg + pg).
 */
export function extractDbErrorCodes(err: unknown): Set<string> {
  const codes = new Set<string>()
  const visited = new Set<unknown>()

  const visit = (value: unknown) => {
    if (!isRecord(value) || visited.has(value)) return
    visited.add(value)

    if (typeof value.code === 'string') codes.add(value.code)
    if (typeof value.errorCode === 'string') codes.add(value.errorCode)
    if (typeof value.originalCode === 'string') codes.add(value.originalCode)

    if ('cause' in value) visit(value.cause)
    if (isRecord(value.meta) && 'driverAdapterError' in value.meta) {
      visit(value.meta.driverAdapterError)
    }
    if (Array.isArray(value.errors)) {
      for (const nested of value.errors) visit(nested)
    }
  }

  visit(err)
  return codes
}

export function isDbUnavailableError(err: unknown): boolean {
  if (err instanceof Prisma.PrismaClientInitializationError) return true
  const codes = extractDbErrorCodes(err)
  for (const code of codes) {
    if (DB_UNAVAILABLE_CODES.has(code)) return true
  }
  return false
}

/**
 * Czy transakcję można bezpiecznie ponowić: konflikt rozwiązany przez ROLLBACK albo błąd,
 * przy którym nic nie zostało wysłane do bazy. Zerwane połączenie (mogło być po COMMIT) → false.
 */
export function isTransientDbError(err: unknown): boolean {
  if (err instanceof HttpError) return false
  const codes = extractDbErrorCodes(err)
  let connectPhaseOnly = err instanceof Prisma.PrismaClientInitializationError
  for (const code of codes) {
    if (DB_TRANSIENT_CONFLICT_CODES.has(code)) return true
    if (DB_RETRY_SAFE_UNAVAILABLE_CODES.has(code)) connectPhaseOnly = true
  }
  if (!connectPhaseOnly) return false
  for (const code of codes) {
    if (DB_UNAVAILABLE_CODES.has(code) && !DB_RETRY_SAFE_UNAVAILABLE_CODES.has(code)) return false
  }
  return true
}

export interface DbRetryOptions {
  /** Maksymalna liczba ponowień po pierwszej nieudanej próbie (domyślnie 2 → łącznie 3 próby) */
  maxRetries?: number
  /** Bazowe opóźnienia w ms przed kolejnymi ponowieniami (domyślnie [100, 250]) */
  delaysMs?: readonly number[]
  /** Nazwa operacji do wpisów w logach Pino */
  operation?: string
  /** Funkcja opóźnienia (do podmiany w testach) */
  sleep?: (ms: number) => Promise<void>
  /** Generator [0, 1) dla jittera opóźnienia (do podmiany w testach) */
  random?: () => number
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms)
  })
}

/**
 * Ponawia transakcję zapisu w PostgreSQL przy przejściowych błędach (deadlock, błąd serializacji,
 * nieudane nawiązanie połączenia/timeout puli). Nigdy nie ponawia HttpError (4xx), błędów walidacji
 * ani zerwanego w trakcie połączenia (patrz isTransientDbError).
 */
export async function withDbRetry<T>(
  operationFn: () => Promise<T>,
  options: DbRetryOptions = {}
): Promise<T> {
  const maxRetries = options.maxRetries ?? DEFAULT_MAX_RETRIES
  const delaysMs = options.delaysMs ?? DEFAULT_DELAYS_MS
  const sleep = options.sleep ?? defaultSleep
  const random = options.random ?? Math.random

  for (let attempt = 0; ; attempt++) {
    try {
      return await operationFn()
    } catch (err) {
      if (attempt >= maxRetries || !isTransientDbError(err)) {
        throw err
      }

      const fallbackDelay =
        (delaysMs.at(-1) ?? 250) * 2 ** Math.max(0, attempt - delaysMs.length + 1)
      const baseDelay = delaysMs[attempt] ?? fallbackDelay
      const delayMs = Math.max(0, Math.round(baseDelay * (0.85 + random() * 0.3)))

      logger.warn(
        {
          err,
          ...(options.operation ? { operation: options.operation } : {}),
          attempt: attempt + 1,
          maxAttempts: maxRetries + 1,
          delayMs,
        },
        'Przejściowy błąd bazy danych — ponawianie transakcji'
      )

      await sleep(delayMs)
    }
  }
}
