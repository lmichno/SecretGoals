import request from 'supertest'
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest'
import { logger } from '../src/logger.js'
import { app, prisma } from './helpers.js'

afterEach(() => {
  vi.restoreAllMocks()
})
afterAll(() => prisma.$disconnect())

describe('GET /api/health', () => {
  it('zwraca ok, gdy baza odpowiada', async () => {
    const res = await request(app).get('/api/health')

    expect(res.status).toBe(200)
    expect(res.body).toMatchObject({ status: 'ok', timestamp: expect.any(String) })
  })

  it('zwraca 500 bez szczegółów, gdy baza nie odpowiada', async () => {
    const dbError = new Error('ECONNREFUSED')
    vi.spyOn(prisma, '$queryRaw').mockRejectedValue(dbError)
    const log = vi.spyOn(logger, 'error').mockImplementation(() => {})

    const res = await request(app).get('/api/health')

    expect(res.status).toBe(500)
    expect(res.body).toEqual({ status: 'error', error: 'Błąd połączenia z bazą danych' })
    expect(log).toHaveBeenCalledWith({ err: dbError }, 'Błąd połączenia z bazą')
  })
})
