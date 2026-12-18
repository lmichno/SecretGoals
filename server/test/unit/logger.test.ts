import { Writable } from 'node:stream'
import { describe, expect, it } from 'vitest'
import {
  createLogger,
  resolveLoggerContext,
  resolveRequestId,
  shouldUsePrettyTransport,
} from '../../src/logger.js'

function createCaptureStream() {
  const lines: string[] = []
  const stream = new Writable({
    write(chunk: Buffer, _encoding, callback) {
      lines.push(chunk.toString('utf8'))
      callback()
    },
  })
  return { lines, stream }
}

describe('logger (kontekst bazowy, RODO, pino-pretty)', () => {
  it('dokłada automatycznie service, env i version do każdej linii logu', () => {
    const { lines, stream } = createCaptureStream()
    const log = createLogger(stream, {
      NODE_ENV: 'production',
      APP_ENV: 'prod',
      APP_VERSION: 'abc1234',
      LOG_LEVEL: 'info',
    })

    log.info({ event: 'goal.created', goalId: 'g-1' }, 'goal created')

    expect(lines).toHaveLength(1)
    const entry = JSON.parse(lines[0] ?? '{}') as Record<string, unknown>
    expect(entry.service).toBe('secretgoals-backend')
    expect(entry.env).toBe('prod')
    expect(entry.version).toBe('abc1234')
    expect(entry.event).toBe('goal.created')
    expect(entry.goalId).toBe('g-1')
    expect(entry.msg).toBe('goal created')
  })

  it('resolveLoggerContext używa rozsądnych wartości domyślnych', () => {
    expect(resolveLoggerContext({})).toEqual({
      service: 'secretgoals-backend',
      env: 'development',
      version: 'dev',
    })
    expect(
      resolveLoggerContext({
        SERVICE_NAME: 'custom-svc',
        NODE_ENV: 'production',
        npm_package_version: '1.0.0',
      })
    ).toEqual({
      service: 'custom-svc',
      env: 'production',
      version: '1.0.0',
    })
  })

  it('wycina z logów e-mail, hasła, tokeny, ciasteczka i adresy IP (RODO)', () => {
    const { lines, stream } = createCaptureStream()
    const log = createLogger(stream, { LOG_LEVEL: 'info' })

    log.info(
      {
        email: 'sekret@example.com',
        password: 'TajneHaslo123',
        token: 'jwt-super-tajny',
        ip: '203.0.113.10',
        remoteAddress: '198.51.100.20',
        req: {
          headers: {
            authorization: 'Bearer abc',
            cookie: 'sg_token=xyz',
            'x-forwarded-for': '203.0.113.11',
            'x-real-ip': '203.0.113.12',
          },
          remoteAddress: '198.51.100.21',
          body: { email: 'body@example.com', password: 'BodyHaslo123' },
        },
        res: {
          headers: { 'set-cookie': 'sg_token=nowy; HttpOnly' },
        },
      },
      'test rodo'
    )

    const raw = lines[0] ?? ''
    expect(raw).not.toContain('sekret@example.com')
    expect(raw).not.toContain('body@example.com')
    expect(raw).not.toContain('TajneHaslo123')
    expect(raw).not.toContain('BodyHaslo123')
    expect(raw).not.toContain('jwt-super-tajny')
    expect(raw).not.toContain('203.0.113.10')
    expect(raw).not.toContain('203.0.113.11')
    expect(raw).not.toContain('203.0.113.12')
    expect(raw).not.toContain('198.51.100.20')
    expect(raw).not.toContain('198.51.100.21')
    expect(raw).not.toContain('Bearer abc')
    expect(raw).not.toContain('sg_token=xyz')
    expect(raw).not.toContain('sg_token=nowy')
  })

  it('włącza pino-pretty tylko w lokalnym developmencie bez własnego strumienia', () => {
    expect(shouldUsePrettyTransport({ NODE_ENV: 'development' }, false)).toBe(true)
    expect(shouldUsePrettyTransport({}, false)).toBe(true)
    expect(shouldUsePrettyTransport({ NODE_ENV: 'development', LOG_FORMAT: 'json' }, false)).toBe(
      false
    )
    expect(shouldUsePrettyTransport({ NODE_ENV: 'production' }, false)).toBe(false)
    expect(shouldUsePrettyTransport({ NODE_ENV: 'test' }, false)).toBe(false)
    expect(shouldUsePrettyTransport({ NODE_ENV: 'development' }, true)).toBe(false)
  })

  it('resolveRequestId odrzuca niepoprawny nagłówek i generuje UUID', () => {
    expect(resolveRequestId('ok_id-123.abc')).toBe('ok_id-123.abc')
    expect(resolveRequestId('zly\nid')).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
    )
    expect(resolveRequestId(undefined)).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
    )
  })
})
