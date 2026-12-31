import type { NextFunction, Request, Response } from 'express'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Prisma } from '../../src/generated/prisma/client.js'
import { logger } from '../../src/logger.js'
import { errorHandler, notFoundHandler } from '../../src/middleware/errorHandler.js'
import { HttpError } from '../../src/utils/httpError.js'

/** Minimalna atrapa Response: zapamiętuje status i treść odpowiedzi */
function fakeResponse(headersSent = false) {
  const res = { headersSent, status: vi.fn(), json: vi.fn() }
  res.status.mockReturnValue(res)
  res.json.mockReturnValue(res)
  return res
}

function handle(err: unknown, res = fakeResponse(), reqId?: string) {
  const next = vi.fn()
  const req = (reqId ? { id: reqId } : {}) as unknown as Request
  errorHandler(err, req, res as unknown as Response, next as NextFunction)
  return { res, next }
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('errorHandler (ADR-006, ADR-024)', () => {
  it('HttpError bez pól daje { error } i nie dokłada requestId dla 4xx', () => {
    const { res } = handle(new HttpError(401, 'Musisz się zalogować'), fakeResponse(), 'req-123')

    expect(res.status).toHaveBeenCalledWith(401)
    expect(res.json).toHaveBeenCalledWith({ error: 'Musisz się zalogować' })
  })

  it('HttpError z polami daje { error, fields }', () => {
    const fields = { email: 'Ten adres e-mail jest już zajęty' }
    const { res } = handle(
      new HttpError(409, 'Konto już istnieje', fields),
      fakeResponse(),
      'req-1'
    )

    expect(res.status).toHaveBeenCalledWith(409)
    expect(res.json).toHaveBeenCalledWith({ error: 'Konto już istnieje', fields })
  })

  it('HttpError 5xx dokłada requestId, gdy obecny', () => {
    const { res } = handle(new HttpError(503, 'Przerwa techniczna'), fakeResponse(), 'req-503')

    expect(res.status).toHaveBeenCalledWith(503)
    expect(res.json).toHaveBeenCalledWith({
      error: 'Przerwa techniczna',
      requestId: 'req-503',
    })
  })

  it('niepoprawny JSON z express.json daje 400', () => {
    const syntaxError = Object.assign(new SyntaxError('Unexpected end'), { body: '{"email":' })

    const { res } = handle(syntaxError)

    expect(res.status).toHaveBeenCalledWith(400)
    expect(res.json).toHaveBeenCalledWith({ error: 'Niepoprawny format danych (JSON)' })
  })

  it('PayloadTooLargeError (entity.too.large) daje 413', () => {
    const payloadError = Object.assign(new Error('request entity too large'), {
      type: 'entity.too.large',
      status: 413,
    })

    const { res } = handle(payloadError, fakeResponse(), 'req-413')

    expect(res.status).toHaveBeenCalledWith(413)
    expect(res.json).toHaveBeenCalledWith({ error: 'Przesłane dane są zbyt duże' })
  })

  it.each(['P1001', 'P1002', 'P2024', '08006', 'ECONNREFUSED'])(
    'błąd niedostępności bazy (%s) daje 503 z requestId i loguje error',
    (code) => {
      const log = vi.spyOn(logger, 'error').mockImplementation(() => {})
      const dbError = Object.assign(new Error('db unavailable'), { code })

      const { res } = handle(dbError, fakeResponse(), 'req-db-503')

      expect(res.status).toHaveBeenCalledWith(503)
      expect(res.json).toHaveBeenCalledWith({
        error: 'Usługa jest chwilowo niedostępna. Spróbuj ponownie za chwilę.',
        requestId: 'req-db-503',
      })
      expect(log).toHaveBeenCalledWith(
        { err: dbError, requestId: 'req-db-503' },
        'Baza danych chwilowo niedostępna'
      )
    }
  )

  it('PrismaClientInitializationError daje 503', () => {
    const log = vi.spyOn(logger, 'error').mockImplementation(() => {})
    const initError = new Prisma.PrismaClientInitializationError('Cannot reach DB', '7.10.1')

    const { res } = handle(initError)

    expect(res.status).toHaveBeenCalledWith(503)
    expect(res.json).toHaveBeenCalledWith({
      error: 'Usługa jest chwilowo niedostępna. Spróbuj ponownie za chwilę.',
    })
    expect(log).toHaveBeenCalledWith({ err: initError }, 'Baza danych chwilowo niedostępna')
  })

  it.each(['P2034', '40P01', '40001'])(
    'konflikt zapisu / deadlock (%s) daje 409 bez requestId i loguje warn',
    (code) => {
      const log = vi.spyOn(logger, 'warn').mockImplementation(() => {})
      const conflictError = Object.assign(new Error('conflict'), { code })

      const { res } = handle(conflictError, fakeResponse(), 'req-409')

      expect(res.status).toHaveBeenCalledWith(409)
      expect(res.json).toHaveBeenCalledWith({
        error: 'Konflikt zapisu danych. Spróbuj ponownie.',
      })
      expect(log).toHaveBeenCalledWith(
        { err: conflictError, requestId: 'req-409' },
        'Konflikt zapisu w bazie danych'
      )
    }
  )

  it.each(['P2002', '23505'])(
    'naruszenie unikalności (%s) daje 409 z komunikatem, że rekord już istnieje',
    (code) => {
      const log = vi.spyOn(logger, 'warn').mockImplementation(() => {})
      const uniqueError = Object.assign(new Error('unique'), { code })

      const { res } = handle(uniqueError, fakeResponse(), 'req-409')

      expect(res.status).toHaveBeenCalledWith(409)
      expect(res.json).toHaveBeenCalledWith({ error: 'Taki rekord już istnieje.' })
      expect(log).toHaveBeenCalledWith(
        { err: uniqueError, requestId: 'req-409' },
        'Naruszenie unikalności w bazie danych'
      )
    }
  )

  it('deadlock zagnieżdżony w meta.driverAdapterError (Prisma 7) daje 409', () => {
    const log = vi.spyOn(logger, 'warn').mockImplementation(() => {})
    const nestedError = Object.assign(new Error('driver adapter error'), {
      meta: { driverAdapterError: { cause: { originalCode: '40P01' } } },
    })

    const { res } = handle(nestedError)

    expect(res.status).toHaveBeenCalledWith(409)
    expect(res.json).toHaveBeenCalledWith({
      error: 'Konflikt zapisu danych. Spróbuj ponownie.',
    })
    expect(log).toHaveBeenCalledWith({ err: nestedError }, 'Konflikt zapisu w bazie danych')
  })

  it('brak rekordu Prisma (P2025) daje 404 bez requestId', () => {
    const notFoundError = Object.assign(new Error('Record to update not found'), { code: 'P2025' })

    const { res } = handle(notFoundError, fakeResponse(), 'req-404')

    expect(res.status).toHaveBeenCalledWith(404)
    expect(res.json).toHaveBeenCalledWith({ error: 'Nie znaleziono zasobu' })
  })

  it('nieznany błąd daje 500 bez szczegółów, szczegóły tylko w logu', () => {
    const log = vi.spyOn(logger, 'error').mockImplementation(() => {})
    const error = new Error('connection terminated unexpectedly')

    const { res } = handle(error)

    expect(res.status).toHaveBeenCalledWith(500)
    expect(res.json).toHaveBeenCalledWith({
      error: 'Wystąpił błąd serwera. Spróbuj ponownie później.',
    })
    expect(log).toHaveBeenCalledWith({ err: error }, 'Nieobsłużony błąd')
  })

  it('nieznany błąd z req.id dokłada requestId do JSON i logu', () => {
    const log = vi.spyOn(logger, 'error').mockImplementation(() => {})
    const error = new Error('unexpected crash')

    const { res } = handle(error, fakeResponse(), 'req-500-abc')

    expect(res.status).toHaveBeenCalledWith(500)
    expect(res.json).toHaveBeenCalledWith({
      error: 'Wystąpił błąd serwera. Spróbuj ponownie później.',
      requestId: 'req-500-abc',
    })
    expect(log).toHaveBeenCalledWith({ err: error, requestId: 'req-500-abc' }, 'Nieobsłużony błąd')
  })

  it('błąd z polem status, który nie pochodzi od Expressa, nadal daje 500', () => {
    vi.spyOn(logger, 'error').mockImplementation(() => {})

    const { res } = handle(Object.assign(new Error('zewnętrzne API'), { status: 404 }))

    expect(res.status).toHaveBeenCalledWith(500)
  })

  it('gdy nagłówki już wysłano, oddaje błąd dalej do Expressa', () => {
    const error = new HttpError(400, 'x')

    const { res, next } = handle(error, fakeResponse(true))

    expect(next).toHaveBeenCalledWith(error)
    expect(res.status).not.toHaveBeenCalled()
  })
})

describe('notFoundHandler', () => {
  it('przekazuje HttpError 404', () => {
    const next = vi.fn()

    notFoundHandler({} as Request, {} as Response, next)

    const error = next.mock.calls[0]?.[0] as HttpError
    expect(error).toBeInstanceOf(HttpError)
    expect(error.status).toBe(404)
    expect(error.message).toBe('Nie znaleziono')
  })
})
