import request from 'supertest'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { app, prisma, resetDatabase } from './helpers.js'

const credentials = { email: 'test@secretgoals.pl', password: 'haslo1234' }

beforeEach(resetDatabase)
afterAll(() => prisma.$disconnect())

// Podstawowe scenariusze US01, żeby aktualizacje bibliotek (Prisma, Express) nie zepsuły logowania
describe('US01: rejestracja i logowanie', () => {
  it('rejestruje konto z aliasem i nie zwraca hasła', async () => {
    const res = await request(app).post('/api/auth/register').send(credentials)

    expect(res.status).toBe(201)
    expect(res.body.alias).toEqual(expect.any(String))
    expect(res.body).not.toHaveProperty('passwordHash')
    expect(res.headers['set-cookie']?.[0]).toMatch(/^sg_token=/)
  })

  it('zajęty e-mail zwraca 409', async () => {
    await request(app).post('/api/auth/register').send(credentials)

    const res = await request(app).post('/api/auth/register').send(credentials)

    expect(res.status).toBe(409)
  })

  it('loguje i zwraca dane w /api/auth/me', async () => {
    await request(app).post('/api/auth/register').send(credentials)
    const agent = request.agent(app)

    const login = await agent.post('/api/auth/login').send(credentials)
    const me = await agent.get('/api/auth/me')

    expect(login.status).toBe(200)
    expect(me.status).toBe(200)
    expect(me.body.email).toBe(credentials.email)
  })

  it('złe hasło zwraca 401', async () => {
    await request(app).post('/api/auth/register').send(credentials)

    const res = await request(app)
      .post('/api/auth/login')
      .send({ ...credentials, password: 'zlehaslo1' })

    expect(res.status).toBe(401)
  })

  it('niepoprawny JSON zwraca 400 w formacie API', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .set('Content-Type', 'application/json')
      .send('{"email":')

    expect(res.status).toBe(400)
    expect(res.body).toEqual({ error: 'Niepoprawny format danych (JSON)' })
  })

  it('nieznana ścieżka pod /api zwraca 404', async () => {
    const res = await request(app).get('/api/nie-ma')

    expect(res.status).toBe(404)
    expect(res.body).toEqual({ error: 'Nie znaleziono' })
  })
})

/** Ciasteczko sg_token z nagłówka Set-Cookie (albo undefined) */
function authCookie(res: request.Response) {
  const header = res.headers['set-cookie'] as unknown as string[] | undefined
  return header?.find((cookie) => cookie.startsWith('sg_token='))
}

describe('US01: rejestracja', () => {
  it('ciasteczko sg_token jest httpOnly, SameSite=Lax, ważne 7 dni', async () => {
    const res = await request(app).post('/api/auth/register').send(credentials)

    const cookie = authCookie(res)
    expect(cookie).toMatch(/HttpOnly/)
    expect(cookie).toMatch(/SameSite=Lax/)
    expect(cookie).toMatch(/Path=\//)
    expect(cookie).toMatch(/Max-Age=604800/)
    // Poza produkcją bez Secure, żeby działało na http://localhost
    expect(cookie).not.toMatch(/Secure/)
  })

  it('zapisuje e-mail małymi literami i hash bcrypt zamiast hasła', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ email: '  Test@SecretGoals.PL ', password: credentials.password })

    expect(res.status).toBe(201)
    expect(res.body).toEqual({
      id: expect.any(String),
      alias: expect.any(String),
      email: credentials.email,
    })
    const saved = await prisma.user.findUniqueOrThrow({ where: { id: res.body.id } })
    expect(saved.email).toBe(credentials.email)
    expect(saved.passwordHash).toMatch(/^\$2[aby]\$10\$/)
    expect(saved.passwordHash).not.toContain(credentials.password)
  })

  it('nadaje alias w formacie PrzymiotnikRzeczownikLiczba, inny dla każdego konta', async () => {
    const first = await request(app).post('/api/auth/register').send(credentials)
    const second = await request(app)
      .post('/api/auth/register')
      .send({ ...credentials, email: 'inny@secretgoals.pl' })

    expect(first.body.alias).toMatch(/^\p{Lu}\p{Ll}+\p{Lu}\p{Ll}+\d{2,4}$/u)
    expect(second.body.alias).not.toBe(first.body.alias)
  })

  it('zajęty e-mail w innej wielkości liter też daje 409 z polem email', async () => {
    await request(app).post('/api/auth/register').send(credentials)

    const res = await request(app)
      .post('/api/auth/register')
      .send({ ...credentials, email: 'TEST@secretgoals.pl' })

    expect(res.status).toBe(409)
    expect(res.body).toEqual({
      error: 'Konto z tym adresem e-mail już istnieje',
      fields: { email: 'Ten adres e-mail jest już zajęty' },
    })
    expect(await prisma.user.count()).toBe(1)
  })

  it('równoczesne rejestracje tego samego e-maila: jedna 201, reszta 409 (nie 500)', async () => {
    const results = await Promise.all(
      Array.from({ length: 3 }, () => request(app).post('/api/auth/register').send(credentials))
    )

    const statuses = results.map((res) => res.status)
    expect(statuses.filter((status) => status === 201)).toHaveLength(1)
    expect(statuses.filter((status) => status === 409)).toHaveLength(2)
    expect(await prisma.user.count()).toBe(1)
  })

  it.each([
    ['pusty formularz', {}, { email: 'Podaj adres e-mail', password: 'Podaj hasło' }],
    [
      'zły e-mail',
      { email: 'zly-email', password: 'haslo1234' },
      { email: 'Podaj poprawny adres e-mail' },
    ],
    [
      'hasło krótsze niż 8 znaków',
      { ...credentials, password: 'krotkie' },
      { password: 'Hasło musi mieć co najmniej 8 znaków' },
    ],
    [
      'hasło dłuższe niż 72 bajty',
      { ...credentials, password: 'a'.repeat(73) },
      { password: 'Hasło jest za długie (maksymalnie 72 znaki)' },
    ],
  ])('%s: 400 z polami, bez konta i ciasteczka', async (_case, body, fields) => {
    const res = await request(app).post('/api/auth/register').send(body)

    expect(res.status).toBe(400)
    expect(res.body).toEqual({ error: 'Popraw zaznaczone pola', fields })
    expect(authCookie(res)).toBeUndefined()
    expect(await prisma.user.count()).toBe(0)
  })
})

describe('US01: logowanie i sesja', () => {
  it('nieznany e-mail i złe hasło dają ten sam komunikat 401 bez ciasteczka', async () => {
    await request(app).post('/api/auth/register').send(credentials)

    const unknown = await request(app)
      .post('/api/auth/login')
      .send({ email: 'nie-ma@secretgoals.pl', password: credentials.password })
    const wrong = await request(app)
      .post('/api/auth/login')
      .send({ ...credentials, password: 'zlehaslo1' })

    expect(unknown.status).toBe(401)
    expect(unknown.body).toEqual({ error: 'Nieprawidłowy e-mail lub hasło' })
    expect(wrong.body).toEqual(unknown.body)
    expect(authCookie(unknown)).toBeUndefined()
    expect(authCookie(wrong)).toBeUndefined()
  })

  it('logowanie nie sprawdza reguł hasła: krótkie hasło daje 401, nie 400', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ ...credentials, password: 'abc' })

    expect(res.status).toBe(401)
  })

  it('logowanie bez danych daje 400 z polami', async () => {
    const res = await request(app).post('/api/auth/login').send({})

    expect(res.status).toBe(400)
    expect(res.body.fields).toEqual({ email: 'Podaj adres e-mail', password: 'Podaj hasło' })
  })

  it('logowanie działa niezależnie od wielkości liter w e-mailu i nie zwraca hasha', async () => {
    const registered = await request(app).post('/api/auth/register').send(credentials)

    const res = await request(app)
      .post('/api/auth/login')
      .send({ ...credentials, email: ' TEST@SecretGoals.pl ' })

    expect(res.status).toBe(200)
    expect(res.body).toEqual(registered.body)
    expect(authCookie(res)).toMatch(/^sg_token=[\w-]+\.[\w-]+\.[\w-]+;/)
  })

  it('/me bez ciasteczka daje 401', async () => {
    const res = await request(app).get('/api/auth/me')

    expect(res.status).toBe(401)
    expect(res.body).toEqual({ error: 'Musisz się zalogować' })
  })

  it('/me ze sfałszowanym tokenem daje 401 i czyści ciasteczko', async () => {
    const res = await request(app).get('/api/auth/me').set('Cookie', 'sg_token=nie.prawdziwy.token')

    expect(res.status).toBe(401)
    expect(authCookie(res)).toMatch(/^sg_token=;.*Expires=Thu, 01 Jan 1970/)
  })

  it('/me po usunięciu konta daje 401 i czyści ciasteczko', async () => {
    const agent = request.agent(app)
    const registered = await agent.post('/api/auth/register').send(credentials)
    await prisma.user.delete({ where: { id: registered.body.id } })

    const res = await agent.get('/api/auth/me')

    expect(res.status).toBe(401)
    expect(authCookie(res)).toMatch(/^sg_token=;/)
  })

  it('wylogowanie daje 204, czyści ciasteczko i kończy sesję', async () => {
    const agent = request.agent(app)
    await agent.post('/api/auth/register').send(credentials)

    const logout = await agent.post('/api/auth/logout')
    const me = await agent.get('/api/auth/me')

    expect(logout.status).toBe(204)
    expect(authCookie(logout)).toMatch(/^sg_token=;/)
    expect(me.status).toBe(401)
  })
})

// Błąd zgłoszony 2026-12-18: alias wylosowany w formularzu rejestracji nie trafiał do konta
describe('US01: alias wybrany przy rejestracji', () => {
  it('GET /api/auth/alias zwraca wolny alias w formacie z generatora', async () => {
    const res = await request(app).get('/api/auth/alias')

    expect(res.status).toBe(200)
    expect(res.body.alias).toMatch(/^\p{Lu}\p{Ll}+\p{Lu}\p{Ll}+\d+$/u)
    expect(res.headers['cache-control']).toBe('no-store')
  })

  it('konto dostaje alias wylosowany w formularzu', async () => {
    const { body: suggestion } = await request(app).get('/api/auth/alias')
    const agent = request.agent(app)

    const res = await agent
      .post('/api/auth/register')
      .send({ ...credentials, alias: suggestion.alias })
    const me = await agent.get('/api/auth/me')

    expect(res.status).toBe(201)
    expect(res.body.alias).toBe(suggestion.alias)
    expect(me.body.alias).toBe(suggestion.alias)
  })

  it('bez aliasu serwer losuje go sam (zgodność wstecz)', async () => {
    const res = await request(app).post('/api/auth/register').send(credentials)

    expect(res.status).toBe(201)
    expect(res.body.alias).toEqual(expect.any(String))
  })

  it('zajęty alias zwraca 409 z błędem pola alias', async () => {
    await request(app)
      .post('/api/auth/register')
      .send({ email: 'pierwszy@secretgoals.pl', password: 'haslo1234', alias: 'CichyLis42' })

    const res = await request(app)
      .post('/api/auth/register')
      .send({ ...credentials, alias: 'CichyLis42' })

    expect(res.status).toBe(409)
    expect(res.body.fields).toHaveProperty('alias')
    expect(await prisma.user.count({ where: { email: credentials.email } })).toBe(0)
  })

  it.each(['JanKowalski12', 'CichyLis', 'CichyLis042', 'CichyLis123', 'cichylis42', 123])(
    'alias spoza generatora (%s) zwraca 400',
    async (alias) => {
      const res = await request(app)
        .post('/api/auth/register')
        .send({ ...credentials, alias })

      expect(res.status).toBe(400)
      expect(res.body.fields).toHaveProperty('alias')
    }
  )
})
