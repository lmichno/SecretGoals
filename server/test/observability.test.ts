import { Writable } from 'node:stream'
import request from 'supertest'
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest'
import { createLogger, resolveRequestId } from '../src/logger.js'
import { app, prisma } from './helpers.js'

afterEach(() => {
  vi.restoreAllMocks()
})
afterAll(() => prisma.$disconnect())

describe('Obserwowalność i konfiguracja HTTP backendu', () => {
  it('GET /metrics zwraca metryki Prometheusa bez uwierzytelniania i poza /api', async () => {
    await request(app).get('/api/health')
    await request(app).get('/api/nieistniejaca-sciezka')

    const res = await request(app).get('/metrics')

    expect(res.status).toBe(200)
    expect(res.headers['content-type']).toContain('text/plain')
    expect(res.text).toContain('http_request_duration_seconds_count')
    expect(res.text).toMatch(
      /http_request_duration_seconds_count\{[^}]*method="GET"[^}]*route="\/api\/health\/"[^}]*status_code="200"[^}]*\}/
    )
    expect(res.text).toMatch(
      /http_request_duration_seconds_count\{[^}]*method="GET"[^}]*route="unmatched"[^}]*status_code="404"[^}]*\}/
    )
    expect(res.text).not.toContain('route="/metrics"')
  })

  it('ustawia trust proxy na 1 dla jednego reverse proxy (Caddy)', () => {
    expect(app.get('trust proxy')).toBe(1)
  })

  it('ogranicza CORS na /api do domen produkcyjnych i nie nakłada CORS na /metrics', async () => {
    const allowedProd = await request(app).get('/api/health').set('Origin', 'https://io.pamelo.pl')
    expect(allowedProd.headers['access-control-allow-origin']).toBe('https://io.pamelo.pl')
    expect(allowedProd.headers['access-control-allow-credentials']).toBe('true')

    const allowedMain = await request(app)
      .get('/api/health')
      .set('Origin', 'https://main.io.pamelo.pl')
    expect(allowedMain.headers['access-control-allow-origin']).toBe('https://main.io.pamelo.pl')

    const disallowed = await request(app)
      .get('/api/health')
      .set('Origin', 'https://zla-domena.example')
    expect(disallowed.headers['access-control-allow-origin']).toBeUndefined()

    const metricsRes = await request(app)
      .get('/metrics')
      .set('Origin', 'https://zla-domena.example')
    expect(metricsRes.status).toBe(200)
  })

  it('logger Pino ukrywa nagłówki Authorization, cookies i hasła w logach JSON', () => {
    const lines: string[] = []
    const stream = new Writable({
      write(chunk: Buffer, _encoding, callback) {
        lines.push(chunk.toString('utf8'))
        callback()
      },
    })

    const testLogger = createLogger(stream)
    testLogger.level = 'info'

    testLogger.info(
      {
        req: {
          headers: {
            authorization: 'Bearer tajny-token',
            cookie: 'sg_token=tajne-ciasteczko',
          },
          body: { email: 'jan@example.com', password: 'SuperTajneHaslo123' },
        },
        res: {
          headers: { 'set-cookie': 'sg_token=nowe-ciasteczko; HttpOnly' },
        },
        user: { passwordHash: '$2b$10$hash' },
      },
      'test redakcji'
    )

    expect(lines).toHaveLength(1)
    const raw = lines[0] ?? ''
    expect(raw).not.toContain('tajny-token')
    expect(raw).not.toContain('tajne-ciasteczko')
    expect(raw).not.toContain('nowe-ciasteczko')
    expect(raw).not.toContain('SuperTajneHaslo123')
    expect(raw).not.toContain('$2b$10$hash')

    const parsed = JSON.parse(raw) as {
      req: { headers: Record<string, string>; body: Record<string, string> }
      res: { headers: Record<string, string> }
      user: Record<string, string>
    }
    expect(parsed.req.headers.authorization).toBe('[REDACTED]')
    expect(parsed.req.headers.cookie).toBe('[REDACTED]')
    expect(parsed.res.headers['set-cookie']).toBe('[REDACTED]')
    expect(parsed.req.body.password).toBe('[REDACTED]')
    expect(parsed.user.passwordHash).toBe('[REDACTED]')
  })

  it('zwraca X-Request-Id w nagłówku: przejmuje poprawny z proxy lub generuje własny', async () => {
    const generated = await request(app).get('/api/health')
    expect(generated.headers['x-request-id']).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
    )

    const forwarded = await request(app).get('/api/health').set('X-Request-Id', 'caddy-req_42.abc')
    expect(forwarded.headers['x-request-id']).toBe('caddy-req_42.abc')

    const sanitized = await request(app)
      .get('/api/health')
      .set('X-Request-Id', 'bad id with spaces!')
    expect(sanitized.headers['x-request-id']).not.toBe('bad id with spaces!')
    expect(sanitized.headers['x-request-id']).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
    )

    expect(resolveRequestId(['first-valid-id', 'second'])).toBe('first-valid-id')
  })

  it('dokłada requestId w JSON wyłącznie dla błędów 5xx, a dla 4xx zachowuje kontrakt ADR-006', async () => {
    const notFound = await request(app)
      .get('/api/nieistniejaca-sciezka')
      .set('X-Request-Id', 'req-404-test')
    expect(notFound.status).toBe(404)
    expect(notFound.headers['x-request-id']).toBe('req-404-test')
    expect(notFound.body).toEqual({ error: 'Nie znaleziono' })

    vi.spyOn(prisma.user, 'findUnique').mockRejectedValue(
      Object.assign(new Error('pool exhausted'), { code: 'P2024' })
    )
    const serverErr = await request(app)
      .post('/api/auth/login')
      .set('X-Request-Id', 'req-503-test')
      .send({ email: 'jan@example.com', password: 'haslo' })

    expect(serverErr.status).toBe(503)
    expect(serverErr.headers['x-request-id']).toBe('req-503-test')
    expect(serverErr.body).toEqual({
      error: 'Usługa jest chwilowo niedostępna. Spróbuj ponownie za chwilę.',
      requestId: 'req-503-test',
    })
  })
})
