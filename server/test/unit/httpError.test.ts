import { describe, expect, it } from 'vitest'
import { HttpError } from '../../src/utils/httpError.js'

describe('HttpError', () => {
  it('przechowuje kod, komunikat i pola', () => {
    const error = new HttpError(400, 'Popraw zaznaczone pola', { email: 'Podaj adres e-mail' })

    expect(error).toBeInstanceOf(Error)
    expect(error.name).toBe('HttpError')
    expect(error.status).toBe(400)
    expect(error.message).toBe('Popraw zaznaczone pola')
    expect(error.fields).toEqual({ email: 'Podaj adres e-mail' })
  })

  it('pola są opcjonalne', () => {
    expect(new HttpError(404, 'Nie znaleziono').fields).toBeUndefined()
  })
})
