import type { NextFunction, Request, Response } from 'express'
import { afterEach, describe, expect, it, vi } from 'vitest'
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

function handle(err: unknown, res = fakeResponse()) {
  const next = vi.fn()
  errorHandler(err, {} as Request, res as unknown as Response, next as NextFunction)
  return { res, next }
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('errorHandler (ADR-006)', () => {
  it('HttpError bez pól daje { error }', () => {
    const { res } = handle(new HttpError(401, 'Musisz się zalogować'))

    expect(res.status).toHaveBeenCalledWith(401)
    expect(res.json).toHaveBeenCalledWith({ error: 'Musisz się zalogować' })
  })

  it('HttpError z polami daje { error, fields }', () => {
    const fields = { email: 'Ten adres e-mail jest już zajęty' }
    const { res } = handle(new HttpError(409, 'Konto już istnieje', fields))

    expect(res.status).toHaveBeenCalledWith(409)
    expect(res.json).toHaveBeenCalledWith({ error: 'Konto już istnieje', fields })
  })

  it('niepoprawny JSON z express.json daje 400', () => {
    const syntaxError = Object.assign(new SyntaxError('Unexpected end'), { body: '{"email":' })

    const { res } = handle(syntaxError)

    expect(res.status).toHaveBeenCalledWith(400)
    expect(res.json).toHaveBeenCalledWith({ error: 'Niepoprawny format danych (JSON)' })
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
