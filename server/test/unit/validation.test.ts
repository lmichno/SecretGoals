import { describe, expect, it } from 'vitest'
import { HttpError } from '../../src/utils/httpError.js'
import { parseCredentials, parseRegistration } from '../../src/utils/validation.js'

const register = { checkPasswordRules: true }
const login = { checkPasswordRules: false }

/** Wywołuje parseCredentials i zwraca pola błędów z HttpError (albo rzuca, gdy błędu nie było) */
function fieldErrors(body: unknown, options = register) {
  try {
    parseCredentials(body, options)
  } catch (error) {
    expect(error).toBeInstanceOf(HttpError)
    const httpError = error as HttpError
    expect(httpError.status).toBe(400)
    expect(httpError.message).toBe('Popraw zaznaczone pola')
    return httpError.fields
  }
  throw new Error('parseCredentials nie rzucił błędu')
}

describe('parseCredentials (US01)', () => {
  it('przycina e-mail i zamienia go na małe litery, hasła nie zmienia', () => {
    const result = parseCredentials(
      { email: '  Ola.Nowak@SecretGoals.PL ', password: ' Haslo 123 ' },
      register
    )

    expect(result).toEqual({ email: 'ola.nowak@secretgoals.pl', password: ' Haslo 123 ' })
  })

  it('ignoruje pola spoza e-maila i hasła', () => {
    const result = parseCredentials(
      { email: 'a@b.pl', password: 'haslo1234', alias: 'Admin1' },
      register
    )

    expect(result).not.toHaveProperty('alias')
  })

  it.each([null, undefined, 'tekst', 42, []])('body %j zwraca błędy obu pól', (body) => {
    expect(fieldErrors(body)).toEqual({ email: 'Podaj adres e-mail', password: 'Podaj hasło' })
  })

  it.each(['', '   ', 123])('pusty albo nietekstowy e-mail (%j)', (email) => {
    expect(fieldErrors({ email, password: 'haslo1234' })).toEqual({ email: 'Podaj adres e-mail' })
  })

  it.each(['ola', 'ola@', 'ola@secretgoals', '@secretgoals.pl', 'ola nowak@sg.pl', 'ola@@sg.pl'])(
    'niepoprawny e-mail %s',
    (email) => {
      expect(fieldErrors({ email, password: 'haslo1234' })).toEqual({
        email: 'Podaj poprawny adres e-mail',
      })
    }
  )

  it('e-mail dłuższy niż 254 znaki jest odrzucany, 254 przechodzi', () => {
    const domain = '@sg.pl'
    const max = `${'a'.repeat(254 - domain.length)}${domain}`

    expect(parseCredentials({ email: max, password: 'haslo1234' }, register).email).toBe(max)
    expect(fieldErrors({ email: `a${max}`, password: 'haslo1234' })).toEqual({
      email: 'Podaj poprawny adres e-mail',
    })
  })

  it('przy rejestracji hasło musi mieć co najmniej 8 znaków', () => {
    expect(fieldErrors({ email: 'a@b.pl', password: '1234567' })).toEqual({
      password: 'Hasło musi mieć co najmniej 8 znaków',
    })
    expect(parseCredentials({ email: 'a@b.pl', password: '12345678' }, register).password).toBe(
      '12345678'
    )
  })

  it('limit 72 bajtów liczy bajty UTF-8, a nie znaki', () => {
    // "ą" to 2 bajty: 36 znaków = 72 bajty (przechodzi), 37 znaków = 74 bajty (za długie)
    expect(parseCredentials({ email: 'a@b.pl', password: 'ą'.repeat(36) }, register).password).toBe(
      'ą'.repeat(36)
    )
    expect(fieldErrors({ email: 'a@b.pl', password: 'ą'.repeat(37) })).toEqual({
      password: 'Hasło jest za długie (maksymalnie 72 znaki)',
    })
  })

  it('przy logowaniu nie sprawdza reguł hasła, tylko czy jest podane', () => {
    expect(parseCredentials({ email: 'a@b.pl', password: 'x' }, login)).toEqual({
      email: 'a@b.pl',
      password: 'x',
    })
    expect(fieldErrors({ email: 'a@b.pl', password: '' }, login)).toEqual({
      password: 'Podaj hasło',
    })
  })
})

describe('parseRegistration (US01, alias z formularza)', () => {
  const body = { email: 'Test@SecretGoals.pl', password: 'haslo1234' }

  it('przekazuje wylosowany alias', () => {
    expect(parseRegistration({ ...body, alias: 'CichyLis42' })).toEqual({
      email: 'test@secretgoals.pl',
      password: 'haslo1234',
      alias: 'CichyLis42',
    })
  })

  it('bez aliasu zwraca same dane logowania', () => {
    expect(parseRegistration({ ...body, alias: '' })).toEqual({
      email: 'test@secretgoals.pl',
      password: 'haslo1234',
    })
  })

  it('zbiera błąd aliasu razem z błędami e-maila i hasła', () => {
    const error = (() => {
      try {
        parseRegistration({ email: '', password: 'x', alias: 'JanKowalski12' })
      } catch (e) {
        return e as HttpError
      }
    })()

    expect(error?.status).toBe(400)
    expect(error?.fields).toEqual({
      alias: expect.any(String),
      email: expect.any(String),
      password: expect.any(String),
    })
  })
})
