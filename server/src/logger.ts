import { randomUUID } from 'node:crypto'
import pino, { type DestinationStream } from 'pino'
import { pinoHttp } from 'pino-http'

/** Dozwolony format nagłówka X-Request-Id (chroni przed log forging / wstrzyknięciem nagłówków) */
const REQUEST_ID_RE = /^[a-zA-Z0-9._-]{1,128}$/

/** Przejmuje poprawny X-Request-Id z proxy (Caddy) albo generuje nowe UUID */
export function resolveRequestId(headerValue: string | string[] | undefined): string {
  const candidate = Array.isArray(headerValue) ? headerValue[0] : headerValue
  if (typeof candidate === 'string' && REQUEST_ID_RE.test(candidate)) {
    return candidate
  }
  return randomUUID()
}

/** Ścieżki pól ukrywanych w logach JSON, żeby tokeny, ciasteczka i hasła nie trafiały na stdout */
export const REDACT_PATHS = [
  'req.headers.authorization',
  'req.headers.cookie',
  'res.headers["set-cookie"]',
  'req.body.password',
  '*.password',
  '*.passwordHash',
]

export function createLogger(stream?: DestinationStream) {
  const options: pino.LoggerOptions = {
    level: process.env.LOG_LEVEL ?? (process.env.NODE_ENV === 'test' ? 'silent' : 'info'),
    redact: {
      paths: REDACT_PATHS,
      censor: '[REDACTED]',
    },
  }
  return stream ? pino(options, stream) : pino(options)
}

export const logger = createLogger()

export const httpLogger = pinoHttp({
  logger,
  genReqId: (req, res) => {
    const id = resolveRequestId(req.headers['x-request-id'])
    res.setHeader('X-Request-Id', id)
    return id
  },
  autoLogging: {
    // Pomijamy częste odpytywanie monitoringu i healthchecka, żeby nie zaśmiecać logów
    ignore: (req) => req.url === '/metrics' || req.url === '/api/health',
  },
})
