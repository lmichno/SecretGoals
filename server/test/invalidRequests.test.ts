import request from 'supertest'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { app, loggedInAgent, prisma, resetDatabase } from './helpers.js'

// Błędy znalezione przez fuzzing (docs/testy/FUZZING.md): każde z tych żądań dawało 500.

beforeEach(resetDatabase)
afterAll(() => prisma.$disconnect())

describe('znak NUL, którego PostgreSQL nie zapisze', () => {
  it.each([
    ['w nazwie celu', { title: 'przed\u0000po' }],
    ['w zagnieżdżonym polu', { title: 'x', extra: [{ a: '\u0000' }] }],
  ])('%s daje 400 i nic nie zapisuje', async (_, body) => {
    const { agent } = await loggedInAgent()

    const res = await agent.post('/api/goals').send(body)

    expect(res.status).toBe(400)
    expect(res.body).toEqual({ error: 'Dane zawierają niedozwolony znak' })
    expect(await prisma.goal.count()).toBe(0)
  })

  it.each(['/api/goals/%00', '/api/feed?cursor=%00', '/api/posts/%00/comments'])(
    'w adresie %s daje 400',
    async (url) => {
      const { agent } = await loggedInAgent()

      const res = await agent.get(url)

      expect(res.status).toBe(400)
      expect(res.body).toEqual({ error: 'Dane zawierają niedozwolony znak' })
    }
  )

  it('zapis %2500 to zwykły tekst „%00”, więc przechodzi dalej', async () => {
    const { agent } = await loggedInAgent()

    expect((await agent.get('/api/goals/%2500')).status).toBe(404)
  })

  it('bardzo głęboko zagnieżdżone body nie przepełnia stosu', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .type('json')
      .send('['.repeat(45_000) + ']'.repeat(45_000))

    expect(res.status).toBe(400)
  })
})

describe('żądania, których Express nie umie odczytać', () => {
  it.each(['%', '%zz', '%E0%A4%A'])('zły zapis procentowy %s w adresie daje 400', async (id) => {
    const { agent } = await loggedInAgent()

    const res = await agent.get(`/api/goals/${id}`)

    expect(res.status).toBe(400)
    expect(res.body).toEqual({ error: 'Niepoprawne żądanie' })
  })

  it.each([
    ['nieznany charset', { 'Content-Type': 'application/json; charset=nieznany' }],
    [
      'nieznany content-encoding',
      { 'Content-Type': 'application/json', 'Content-Encoding': 'nieznany' },
    ],
  ])('%s daje 415', async (_, headers) => {
    const res = await request(app).post('/api/auth/login').set(headers).send('{}')

    expect(res.status).toBe(415)
    expect(res.body).toEqual({ error: 'Nieobsługiwany format danych' })
  })

  it.each(['gzip', 'br'])('body, które nie jest skompresowane %s, daje 400', async (encoding) => {
    const res = await request(app)
      .post('/api/auth/login')
      .set({ 'Content-Type': 'application/json', 'Content-Encoding': encoding })
      .send('{}')

    expect(res.status).toBe(400)
    expect(res.body).toEqual({ error: 'Niepoprawne żądanie' })
  })
})
