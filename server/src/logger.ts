import { randomUUID } from 'node:crypto'
import { createRequire } from 'node:module'
import type { IncomingMessage, ServerResponse } from 'node:http'
import pino, { type DestinationStream } from 'pino'
import { pinoHttp } from 'pino-http'

const require = createRequire(import.meta.url)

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

/**
 * Ścieżki pól ukrywanych w logach JSON, żeby dane osobowe (RODO: e-mail, IP) oraz sekrety
 * (tokeny, ciasteczka, hasła) nigdy nie trafiały na stdout.
 */
export const REDACT_PATHS = [
  'req.headers.authorization',
  'req.headers.cookie',
  'req.headers["x-forwarded-for"]',
  'req.headers["x-real-ip"]',
  'req.headers["cf-connecting-ip"]',
  'req.headers.forwarded',
  'req.remoteAddress',
  'req.remotePort',
  'res.headers["set-cookie"]',
  'req.body.password',
  'req.body.email',
  '*.password',
  '*.passwordHash',
  '*.currentPassword',
  '*.newPassword',
  '*.email',
  '*.token',
  '*.cookie',
  '*.ip',
  '*.remoteAddress',
  'email',
  'password',
  'passwordHash',
  'token',
  'cookie',
  'ip',
  'remoteAddress',
]

export interface LoggerBaseContext {
  service: string
  env: string
  version: string
}

export function resolveLoggerContext(env: NodeJS.ProcessEnv = process.env): LoggerBaseContext {
  return {
    service: env.SERVICE_NAME || 'secretgoals-backend',
    env: env.APP_ENV || env.NODE_ENV || 'development',
    version: env.APP_VERSION || env.npm_package_version || 'dev',
  }
}

export function shouldUsePrettyTransport(
  env: NodeJS.ProcessEnv = process.env,
  hasCustomStream = false
): boolean {
  if (hasCustomStream) return false
  if (env.NODE_ENV === 'production' || env.NODE_ENV === 'test') return false
  if (env.LOG_FORMAT === 'json') return false
  return true
}

function isPinoPrettyAvailable(): boolean {
  try {
    require.resolve('pino-pretty')
    return true
  } catch {
    return false
  }
}

export function createLogger(stream?: DestinationStream, env: NodeJS.ProcessEnv = process.env) {
  const usePretty = shouldUsePrettyTransport(env, Boolean(stream)) && isPinoPrettyAvailable()
  const options: pino.LoggerOptions = {
    level: env.LOG_LEVEL ?? (env.NODE_ENV === 'test' ? 'silent' : 'info'),
    base: resolveLoggerContext(env),
    redact: {
      paths: REDACT_PATHS,
      censor: '[REDACTED]',
    },
    ...(usePretty
      ? {
          transport: {
            target: 'pino-pretty',
            options: {
              colorize: true,
              translateTime: 'HH:MM:ss.l',
              ignore: 'service,env,version',
            },
          },
        }
      : {}),
  }
  return stream ? pino(options, stream) : pino(options)
}

export const logger = createLogger()

type RequestWithUser = IncomingMessage & { userId?: string }

export function createHttpLogger(baseLogger: pino.Logger) {
  return pinoHttp({
    logger: baseLogger,
    // req.log dostaje czysty kontekst z requestId (bez doklejania całego obiektu req do zdarzeń biznesowych)
    quietReqLogger: true,
    customAttributeKeys: {
      reqId: 'requestId',
    },
    genReqId: (req, res) => {
      const id = resolveRequestId(req.headers['x-request-id'])
      res.setHeader('X-Request-Id', id)
      return id
    },
    customProps: (req) => {
      const userId = (req as RequestWithUser).userId
      return userId ? { userId } : {}
    },
    customLogLevel: (_req, res: ServerResponse, err?: Error) => {
      if (err || res.statusCode >= 500) return 'error'
      if (res.statusCode >= 400) return 'warn'
      return 'info'
    },
    // Własne serializery pomijają adresy IP (remoteAddress, X-Forwarded-For) oraz nagłówki/ciasteczka (RODO)
    wrapSerializers: false,
    serializers: {
      req: (req: IncomingMessage) => ({
        method: req.method,
        url: req.url,
      }),
      res: (res: ServerResponse) => ({
        statusCode: res.statusCode,
      }),
      err: pino.stdSerializers.err,
    },
    autoLogging: {
      // Pomijamy częste odpytywanie monitoringu i healthchecka, żeby nie zaśmiecać logów
      ignore: (req) => req.url === '/metrics' || req.url === '/api/health',
    },
  })
}

export const httpLogger = createHttpLogger(logger)
