import type { NextFunction, Request, Response } from 'express'
import { logger } from '../logger.js'
import {
  DB_CONFLICT_CODES,
  DB_NOT_FOUND_CODES,
  DB_UNIQUE_VIOLATION_CODES,
  extractDbErrorCodes,
  isDbUnavailableError,
} from '../utils/dbRetry.js'
import { HttpError } from '../utils/httpError.js'

function getRequestId(req: Request): string | undefined {
  const id = (req as Request & { id?: unknown }).id
  return typeof id === 'string' && id.length > 0 ? id : undefined
}

function isPayloadTooLargeError(err: unknown): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    'type' in err &&
    (err as { type?: unknown }).type === 'entity.too.large'
  )
}

function hasAnyCode(codes: Set<string>, target: Set<string>): boolean {
  for (const code of codes) {
    if (target.has(code)) return true
  }
  return false
}

function logRequestError(
  req: Request,
  level: 'warn' | 'error',
  err: unknown,
  requestId: string | undefined,
  message: string
) {
  if (req.log) {
    req.log[level]({ err }, message)
    return
  }
  logger[level](requestId ? { err, requestId } : { err }, message)
}

/** Nieznana ścieżka pod /api */
export function notFoundHandler(_req: Request, _res: Response, next: NextFunction) {
  next(new HttpError(404, 'Nie znaleziono'))
}

/**
 * Ostatni middleware w łańcuchu (ADR-006, ADR-024). Zamienia każdy błąd na { error, fields? },
 * a przy błędach 5xx dokłada opcjonalne requestId do korelacji z logami Pino.
 * Szczegóły techniczne trafiają tylko do logów serwera.
 */
export function errorHandler(err: unknown, req: Request, res: Response, next: NextFunction) {
  if (res.headersSent) {
    next(err)
    return
  }

  const requestId = getRequestId(req)

  if (err instanceof HttpError) {
    res.status(err.status).json({
      error: err.message,
      ...(err.fields ? { fields: err.fields } : {}),
      ...(err.status >= 500 && requestId ? { requestId } : {}),
    })
    return
  }

  // Niepoprawny JSON w treści żądania (express.json)
  if (err instanceof SyntaxError && 'body' in err) {
    res.status(400).json({ error: 'Niepoprawny format danych (JSON)' })
    return
  }

  // Zbyt duża treść żądania (express.json / body-parser)
  if (isPayloadTooLargeError(err)) {
    res.status(413).json({ error: 'Przesłane dane są zbyt duże' })
    return
  }

  // Błędy techniczne bazy danych (Prisma / PostgreSQL) nieprzechwycone wcześniej przez serwisy
  if (isDbUnavailableError(err)) {
    logRequestError(req, 'error', err, requestId, 'Baza danych chwilowo niedostępna')
    res.status(503).json({
      error: 'Usługa jest chwilowo niedostępna. Spróbuj ponownie za chwilę.',
      ...(requestId ? { requestId } : {}),
    })
    return
  }

  const dbCodes = extractDbErrorCodes(err)

  if (hasAnyCode(dbCodes, DB_UNIQUE_VIOLATION_CODES)) {
    logRequestError(req, 'warn', err, requestId, 'Naruszenie unikalności w bazie danych')
    res.status(409).json({ error: 'Taki rekord już istnieje.' })
    return
  }

  if (hasAnyCode(dbCodes, DB_CONFLICT_CODES)) {
    logRequestError(req, 'warn', err, requestId, 'Konflikt zapisu w bazie danych')
    res.status(409).json({ error: 'Konflikt zapisu danych. Spróbuj ponownie.' })
    return
  }

  if (hasAnyCode(dbCodes, DB_NOT_FOUND_CODES)) {
    res.status(404).json({ error: 'Nie znaleziono zasobu' })
    return
  }

  logRequestError(req, 'error', err, requestId, 'Nieobsłużony błąd')
  res.status(500).json({
    error: 'Wystąpił błąd serwera. Spróbuj ponownie później.',
    ...(requestId ? { requestId } : {}),
  })
}
