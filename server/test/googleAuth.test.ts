import request from 'supertest'
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { OAUTH_COOKIE_NAME } from '../src/controllers/googleAuthController.js'
import { app, prisma, resetDatabase } from './helpers.js'

const CLIENT_ID = 'test-client.apps.googleusercontent.com'

beforeEach(resetDatabase)
afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})
afterAll(() => prisma.$disconnect())

function enableGoogle() {
  vi.stubEnv('GOOGLE_CLIENT_ID', CLIENT_ID)
  vi.stubEnv('GOOGLE_CLIENT_SECRET', 'test-secret')
  vi.stubEnv('GOOGLE_REDIRECT_URI', 'http://localhost:5173/api/auth/google/callback')
}

const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url')

function fakeIdToken(claims: Record<string, unknown>): string {
  return `${encode({ alg: 'RS256' })}.${encode({
    iss: 'https://accounts.google.com',
    aud: CLIENT_ID,
    exp: Math.floor(Date.now() / 1000) + 3600,
    ...claims,
  })}.podpis`
}

/** Podmienia fetch do oauth2.googleapis.com, żeby test nie wychodził do sieci. */
function stubGoogleToken(claims: Record<string, unknown>) {
  const fetchMock = vi.fn(async () =>
    Response.json({ id_token: fakeIdToken(claims), access_token: 'x' })
  )
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

/** Przechodzi przez /api/auth/google i zwraca agenta z ciasteczkiem state oraz sam state. */
async function startFlow(alias?: string) {
  const agent = request.agent(app)
  const res = await agent.get('/api/auth/google').query(alias ? { alias } : {})
  const location = new URL(res.headers.location)
  return { agent, res, state: location.searchParams.get('state') ?? '' }
}

describe('ADR-016: logowanie przez Google bez konfiguracji', () => {
  it('providers zwraca google: false', async () => {
    const res = await request(app).get('/api/auth/providers')

    expect(res.status).toBe(200)
    expect(res.body).toEqual({ google: false })
  })

  it('start i callback nie rzucają błędu, tylko wracają z informacją', async () => {
    const start = await request(app).get('/api/auth/google')
    const callback = await request(app).get('/api/auth/google/callback?code=x&state=y')

    expect(start.status).toBe(302)
    expect(start.headers.location).toBe('/?google=niedostepne')
    expect(callback.status).toBe(302)
    expect(callback.headers.location).toBe('/?google=niedostepne')
  })
})

describe('ADR-016: logowanie przez Google z konfiguracją', () => {
  beforeEach(enableGoogle)

  it('providers zwraca google: true', async () => {
    const res = await request(app).get('/api/auth/providers')

    expect(res.body).toEqual({ google: true })
  })

  it('przekierowuje do Google z minimalnym zakresem, state i PKCE', async () => {
    const { res } = await startFlow()
    const location = new URL(res.headers.location)

    expect(res.status).toBe(302)
    expect(location.origin).toBe('https://accounts.google.com')
    expect(location.searchParams.get('client_id')).toBe(CLIENT_ID)
    expect(location.searchParams.get('scope')).toBe('openid email')
    expect(location.searchParams.get('code_challenge_method')).toBe('S256')
    expect(location.searchParams.get('state')).toBeTruthy()
    expect(res.headers['set-cookie']?.[0]).toMatch(new RegExp(`^${OAUTH_COOKIE_NAME}=.*HttpOnly`))
  })

  it('odrzuca callback z innym state', async () => {
    const fetchMock = stubGoogleToken({ sub: 'g-1', email: 'a@b.pl', email_verified: true })
    const { agent } = await startFlow()

    const res = await agent.get('/api/auth/google/callback').query({ code: 'c', state: 'zly' })

    expect(res.headers.location).toBe('/?google=blad')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('anulowanie u Google wraca z błędem', async () => {
    const { agent, state } = await startFlow()

    const res = await agent
      .get('/api/auth/google/callback')
      .query({ error: 'access_denied', state })

    expect(res.headers.location).toBe('/?google=blad')
  })

  it('zakłada konto z aliasem z formularza i loguje', async () => {
    stubGoogleToken({ sub: 'g-1', email: 'Nowy@Gmail.com', email_verified: true })
    const { agent, state } = await startFlow('CichyLis42')

    const callback = await agent.get('/api/auth/google/callback').query({ code: 'c', state })
    const me = await agent.get('/api/auth/me')

    expect(callback.headers.location).toBe('/cele')
    expect(me.status).toBe(200)
    expect(me.body).toMatchObject({ alias: 'CichyLis42', email: 'nowy@gmail.com' })
    const account = await prisma.authAccount.findFirst({ where: { providerUserId: 'g-1' } })
    expect(account?.provider).toBe('google')
  })

  it('drugie logowanie tym samym kontem Google nie tworzy nowego konta', async () => {
    stubGoogleToken({ sub: 'g-1', email: 'nowy@gmail.com', email_verified: true })
    for (let i = 0; i < 2; i++) {
      const { agent, state } = await startFlow()
      await agent.get('/api/auth/google/callback').query({ code: 'c', state })
    }

    expect(await prisma.user.count()).toBe(1)
  })

  it('łączy Google z istniejącym kontem o tym samym potwierdzonym e-mailu', async () => {
    const registered = await request(app)
      .post('/api/auth/register')
      .send({ email: 'jan@gmail.com', password: 'haslo1234' })
    stubGoogleToken({ sub: 'g-2', email: 'jan@gmail.com', email_verified: true })
    const { agent, state } = await startFlow()

    await agent.get('/api/auth/google/callback').query({ code: 'c', state })
    const me = await agent.get('/api/auth/me')

    expect(me.body.id).toBe(registered.body.id)
    expect(await prisma.user.count()).toBe(1)
  })

  it('niepotwierdzonego e-maila nie łączy ani nie zapisuje', async () => {
    await request(app)
      .post('/api/auth/register')
      .send({ email: 'jan@gmail.com', password: 'haslo1234' })
    stubGoogleToken({ sub: 'g-3', email: 'jan@gmail.com', email_verified: false })
    const { agent, state } = await startFlow()

    await agent.get('/api/auth/google/callback').query({ code: 'c', state })
    const me = await agent.get('/api/auth/me')

    expect(me.body.email).toBeNull()
    expect(await prisma.user.count()).toBe(2)
  })

  it('błąd wymiany kodu wraca na logowanie z błędem', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('{}', { status: 400 }))
    )
    const { agent, state } = await startFlow()

    const res = await agent.get('/api/auth/google/callback').query({ code: 'c', state })

    expect(res.headers.location).toBe('/?google=blad')
    expect(String(res.headers['set-cookie'] ?? '')).not.toMatch(/sg_token=[^;]/)
  })
})
