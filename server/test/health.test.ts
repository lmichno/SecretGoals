import request from 'supertest'
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest'
import { HEALTH_DB_TIMEOUT_MS } from '../src/controllers/healthController.js'
import { logger } from '../src/logger.js'
import { app, prisma } from './helpers.js'

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})
afterAll(() => prisma.$disconnect())

describe('GET /api/health', () => {
  it('zwraca ok, gdy baza odpowiada', async () => {
    const res = await request(app).get('/api/health')

    expect(res.status).toBe(200)
    expect(res.body).toMatchObject({ status: 'ok', timestamp: expect.any(String) })
  })

  it('zwraca 503 bez szczegółów, gdy baza nie odpowiada', async () => {
    const dbError = new Error('ECONNREFUSED')
    vi.spyOn(prisma, '$queryRaw').mockRejectedValue(dbError)
    const log = vi.spyOn(logger, 'error').mockImplementation(() => {})

    const res = await request(app).get('/api/health')

    expect(res.status).toBe(503)
    expect(res.body).toEqual({ status: 'error', error: 'Błąd połączenia z bazą danych' })
    expect(log).toHaveBeenCalledWith({ err: dbError }, 'Błąd połączenia z bazą')
  })

  it('zwraca 503 po przekroczeniu timeoutu zapytania do bazy', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    let queryStarted!: () => void
    const started = new Promise<void>((resolve) => {
      queryStarted = resolve
    })
    vi.spyOn(prisma, '$queryRaw').mockImplementation(() => {
      queryStarted()
      return new Promise(() => {}) as ReturnType<typeof prisma.$queryRaw>
    })
    const log = vi.spyOn(logger, 'error').mockImplementation(() => {})

    const responsePromise = request(app)
      .get('/api/health')
      .then((res) => res)
    await started
    await vi.advanceTimersByTimeAsync(HEALTH_DB_TIMEOUT_MS)
    const res = await responsePromise

    expect(res.status).toBe(503)
    expect(res.body).toEqual({ status: 'error', error: 'Błąd połączenia z bazą danych' })
    expect(log).toHaveBeenCalledTimes(1)
  })
})
