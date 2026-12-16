import pino, { type DestinationStream } from 'pino'
import { pinoHttp } from 'pino-http'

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
  autoLogging: {
    // Pomijamy częste odpytywanie monitoringu i healthchecka, żeby nie zaśmiecać logów
    ignore: (req) => req.url === '/metrics' || req.url === '/api/health',
  },
})
