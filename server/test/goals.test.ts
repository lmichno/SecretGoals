import request from 'supertest'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { MAX_ACTIVE_GOALS } from '../src/domain/goalRules.js'
import { todayInAppZone } from '../src/utils/goalValidation.js'
import { app, loggedInAgent, prisma, resetDatabase } from './helpers.js'

const validGoal = {
  title: 'Bieganie 3 razy w tygodniu',
  description: 'Zaczynam od zera, po kontuzji kolana.',
  category: 'sport',
  type: 'weekly_count',
  targetValue: 3,
  targetDate: '2027-03-01',
  isPublic: true,
}

function addYears(day: string, years: number) {
  return `${Number(day.slice(0, 4)) + years}${day.slice(4)}`
}

beforeEach(resetDatabase)
afterAll(() => prisma.$disconnect())

describe('POST /api/goals (US02)', () => {
  it('scenariusz 1: zapisuje publiczny cel, pokazuje go na liście i tworzy post w feedzie', async () => {
    const { agent, userId } = await loggedInAgent()

    const res = await agent.post('/api/goals').send(validGoal)

    expect(res.status).toBe(201)
    expect(res.body).toMatchObject({
      title: validGoal.title,
      description: validGoal.description,
      category: 'sport',
      type: 'weekly_count',
      targetValue: 3,
      targetDate: '2027-03-01T00:00:00.000Z',
      isPublic: true,
      status: 'active',
    })
    expect(res.body).not.toHaveProperty('userId')

    const list = await agent.get('/api/goals')
    expect(list.status).toBe(200)
    expect(list.body.map((g: { id: string }) => g.id)).toEqual([res.body.id])

    const posts = await prisma.post.findMany({ where: { goalId: res.body.id } })
    expect(posts).toHaveLength(1)
    expect(posts[0]).toMatchObject({ type: 'goal', authorId: userId })
  })

  it('cel prywatny nie tworzy posta', async () => {
    const { agent } = await loggedInAgent()

    const res = await agent.post('/api/goals').send({ ...validGoal, isPublic: false })

    expect(res.status).toBe(201)
    expect(await prisma.post.count()).toBe(0)
  })

  it('same pole nazwy wystarcza: reszta dostaje wartości domyślne', async () => {
    const { agent } = await loggedInAgent()

    const res = await agent.post('/api/goals').send({ title: '  Bez cukru  ' })

    expect(res.status).toBe(201)
    expect(res.body).toMatchObject({
      title: 'Bez cukru',
      description: null,
      category: 'inne',
      type: 'daily_streak',
      targetValue: null,
      targetDate: null,
      isPublic: true,
    })
  })

  it.each([undefined, '', '   ', 42])(
    'scenariusz 2: bez nazwy (%j) zwraca 400 i nic nie zapisuje',
    async (title) => {
      const { agent } = await loggedInAgent()

      const res = await agent.post('/api/goals').send({ ...validGoal, title })

      expect(res.status).toBe(400)
      expect(res.body).toEqual({
        error: 'Popraw zaznaczone pola',
        fields: { title: 'Podaj nazwę celu' },
      })
      expect(await prisma.goal.count()).toBe(0)
    }
  )

  it('zbyt długa nazwa i opis dają oba błędy naraz', async () => {
    const { agent } = await loggedInAgent()

    const res = await agent
      .post('/api/goals')
      .send({ ...validGoal, title: 'a'.repeat(101), description: 'b'.repeat(1001) })

    expect(res.status).toBe(400)
    expect(res.body.fields).toEqual({
      title: 'Nazwa może mieć najwyżej 100 znaków',
      description: 'Opis może mieć najwyżej 1000 znaków',
    })
  })

  it('odrzuca kategorię i typ spoza listy', async () => {
    const { agent } = await loggedInAgent()

    const res = await agent
      .post('/api/goals')
      .send({ ...validGoal, category: 'nauka', type: 'monthly' })

    expect(res.status).toBe(400)
    expect(res.body.fields).toEqual({
      category: 'Wybierz kategorię z listy',
      type: 'Wybierz typ celu',
    })
  })

  it.each([
    ['amount', undefined, 'Podaj kwotę większą od zera'],
    ['amount', 0, 'Podaj kwotę większą od zera'],
    ['amount', '500', 'Podaj kwotę większą od zera'],
    ['amount', 10_000_001, 'Kwota może wynosić najwyżej 10 000 000 zł'],
    ['weekly_count', 8, 'Podaj liczbę od 1 do 7'],
    ['weekly_count', 2.5, 'Podaj liczbę od 1 do 7'],
  ])('typ %s z targetValue %j zwraca 400', async (type, targetValue, message) => {
    const { agent } = await loggedInAgent()

    const res = await agent.post('/api/goals').send({ ...validGoal, type, targetValue })

    expect(res.status).toBe(400)
    expect(res.body.fields).toEqual({ targetValue: message })
  })

  it('cel kwotowy zapisuje kwotę zaokrągloną do groszy', async () => {
    const { agent } = await loggedInAgent()

    const res = await agent
      .post('/api/goals')
      .send({ ...validGoal, type: 'amount', targetValue: 1500.555 })

    expect(res.status).toBe(201)
    expect(res.body.targetValue).toBe(1500.56)
  })

  it('seria dzienna pomija targetValue zamiast zwracać błąd', async () => {
    const { agent } = await loggedInAgent()

    const res = await agent
      .post('/api/goals')
      .send({ ...validGoal, type: 'daily_streak', targetValue: 5 })

    expect(res.status).toBe(201)
    expect(res.body.targetValue).toBeNull()
  })

  it.each([
    ['2026-02-30', 'Podaj poprawną datę'],
    ['01.03.2027', 'Podaj poprawną datę'],
    ['2020-01-01', 'Termin nie może być w przeszłości'],
    [addYears(todayInAppZone(), 6), 'Termin może być najpóźniej za 5 lat'],
  ])('termin %s zwraca 400', async (targetDate, message) => {
    const { agent } = await loggedInAgent()

    const res = await agent.post('/api/goals').send({ ...validGoal, targetDate })

    expect(res.status).toBe(400)
    expect(res.body.fields).toEqual({ targetDate: message })
  })

  it('przyjmuje dzisiejszą datę jako termin', async () => {
    const { agent } = await loggedInAgent()
    const today = todayInAppZone()

    const res = await agent.post('/api/goals').send({ ...validGoal, targetDate: today })

    expect(res.status).toBe(201)
    expect(res.body.targetDate).toBe(`${today}T00:00:00.000Z`)
  })

  it('odrzuca widoczność, która nie jest true/false', async () => {
    const { agent } = await loggedInAgent()

    const res = await agent.post('/api/goals').send({ ...validGoal, isPublic: 'tak' })

    expect(res.status).toBe(400)
    expect(res.body.fields).toEqual({ isPublic: 'Wybierz widoczność' })
  })

  it('ignoruje userId i status z treści: właściciel z tokenu, status active', async () => {
    const { agent, userId } = await loggedInAgent()
    const other = await loggedInAgent('inny@secretgoals.pl')

    const res = await agent
      .post('/api/goals')
      .send({ ...validGoal, userId: other.userId, status: 'completed' })

    expect(res.status).toBe(201)
    expect(res.body.status).toBe('active')
    const saved = await prisma.goal.findUniqueOrThrow({ where: { id: res.body.id } })
    expect(saved.userId).toBe(userId)
  })

  it(`pozwala mieć najwyżej ${MAX_ACTIVE_GOALS} aktywnych celów`, async () => {
    const { agent } = await loggedInAgent()
    for (let i = 0; i < MAX_ACTIVE_GOALS; i++) {
      const res = await agent.post('/api/goals').send({ title: `Cel ${i + 1}` })
      expect(res.status).toBe(201)
    }

    const res = await agent.post('/api/goals').send({ title: 'Jeden za dużo' })

    expect(res.status).toBe(409)
    expect(res.body.error).toMatch(/najwyżej 5 aktywnych celów/)
    expect(await prisma.goal.count()).toBe(MAX_ACTIVE_GOALS)
  })

  it('bez zalogowania zwraca 401', async () => {
    const res = await request(app).post('/api/goals').send(validGoal)

    expect(res.status).toBe(401)
  })
})

describe('GET /api/goals', () => {
  it('zwraca tylko moje cele, bez zarchiwizowanych, najnowsze pierwsze', async () => {
    const me = await loggedInAgent()
    const other = await loggedInAgent('inny@secretgoals.pl')
    await other.agent.post('/api/goals').send({ title: 'Cudzy cel' })
    const first = await me.agent.post('/api/goals').send({ title: 'Pierwszy' })
    const second = await me.agent.post('/api/goals').send({ title: 'Drugi' })
    const archived = await me.agent.post('/api/goals').send({ title: 'Stary' })
    await prisma.goal.update({ where: { id: archived.body.id }, data: { status: 'archived' } })

    const res = await me.agent.get('/api/goals')

    expect(res.status).toBe(200)
    expect(res.body.map((g: { id: string }) => g.id)).toEqual([second.body.id, first.body.id])
    expect(res.body[0]).not.toHaveProperty('userId')
  })
})

describe('GET /api/goals/:id', () => {
  it('zwraca mój cel', async () => {
    const { agent } = await loggedInAgent()
    const created = await agent.post('/api/goals').send(validGoal)

    const res = await agent.get(`/api/goals/${created.body.id}`)

    expect(res.status).toBe(200)
    expect(res.body).toEqual(created.body)
  })

  it('cudzy albo nieistniejący cel daje 404', async () => {
    const owner = await loggedInAgent()
    const created = await owner.agent.post('/api/goals').send(validGoal)
    const other = await loggedInAgent('inny@secretgoals.pl')

    const foreign = await other.agent.get(`/api/goals/${created.body.id}`)
    const missing = await owner.agent.get('/api/goals/nie-ma-takiego')

    expect(foreign.status).toBe(404)
    expect(missing.status).toBe(404)
    expect(foreign.body).toEqual({ error: 'Nie znaleziono celu' })
  })
})

describe('statystyki celu (US03)', () => {
  it('nowy cel serii ma puste statystyki i pierwszy próg 7 dni', async () => {
    const { agent } = await loggedInAgent()

    const res = await agent.post('/api/goals').send({ title: 'Zero nikotyny' })

    expect(res.status).toBe(201)
    expect(res.body.stats).toEqual({
      currentStreak: 0,
      longestStreak: 0,
      total: null,
      percent: null,
      thisWeekCount: null,
      doneToday: false,
      daysToFill: [],
      nextMilestone: { key: 'streak_7', at: 7 },
      deadlinePassed: false,
      supporters: 0,
    })
  })

  it('lista i pojedynczy cel mają statystyki liczone z wpisów', async () => {
    const { agent } = await loggedInAgent()
    const created = await agent.post('/api/goals').send({ title: 'Zero nikotyny' })
    await agent
      .post('/api/goals')
      .send({ title: 'Oszczędzanie', type: 'amount', targetValue: 1000 })
    await prisma.progressEntry.create({
      data: {
        goalId: created.body.id,
        day: new Date(`${todayInAppZone()}T00:00:00.000Z`),
        kind: 'done',
      },
    })

    const list = await agent.get('/api/goals')
    const one = await agent.get(`/api/goals/${created.body.id}`)

    expect(list.body).toHaveLength(2)
    for (const goal of list.body) expect(goal).toHaveProperty('stats')
    expect(one.body.stats).toMatchObject({ currentStreak: 1, doneToday: true })
    const amountGoal = list.body.find((g: { type: string }) => g.type === 'amount')
    expect(amountGoal.stats).toMatchObject({ total: 0, percent: 0 })
  })

  it('kibice to różne osoby wspierające posty celu', async () => {
    const { agent } = await loggedInAgent()
    const { userId: friendId } = await loggedInAgent('kibic@secretgoals.pl')
    const created = await agent.post('/api/goals').send({ title: 'Zero nikotyny' })
    const post = await prisma.post.findFirstOrThrow({ where: { goalId: created.body.id } })
    await prisma.support.create({ data: { postId: post.id, userId: friendId } })

    const one = await agent.get(`/api/goals/${created.body.id}`)

    expect(one.body.stats.supporters).toBe(1)
  })
})

async function goalWithPastDeadline() {
  const { agent } = await loggedInAgent()
  const res = await agent
    .post('/api/goals')
    .send({ title: 'Spłacić kartę', type: 'amount', targetValue: 8000 })
  await prisma.goal.update({
    where: { id: res.body.id },
    data: { targetDate: new Date('2026-01-01T00:00:00.000Z') },
  })
  return { agent, goalId: res.body.id as string }
}

describe('PATCH /api/goals/:id (US03, decyzja po terminie)', () => {
  it('minięty termin jest widoczny w statystykach i można go przedłużyć', async () => {
    const { agent, goalId } = await goalWithPastDeadline()
    expect((await agent.get(`/api/goals/${goalId}`)).body.stats.deadlinePassed).toBe(true)
    const newDate = addYears(todayInAppZone(), 1)

    const res = await agent.patch(`/api/goals/${goalId}`).send({ targetDate: newDate })

    expect(res.status).toBe(200)
    expect(res.body.targetDate).toBe(`${newDate}T00:00:00.000Z`)
    expect(res.body.stats.deadlinePassed).toBe(false)
  })

  it('ręczne zakończenie nie tworzy posta ani nie ustawia ukończenia automatycznego', async () => {
    const { agent, goalId } = await goalWithPastDeadline()
    const postsBefore = await prisma.post.count()

    const res = await agent.patch(`/api/goals/${goalId}`).send({ status: 'completed' })

    expect(res.status).toBe(200)
    expect(res.body.status).toBe('completed')
    expect(await prisma.post.count()).toBe(postsBefore)
    const goal = await prisma.goal.findUniqueOrThrow({ where: { id: goalId } })
    expect(goal.completedReason).toBe('manual')
  })

  it('zarchiwizowany cel znika z listy i nie da się go już zmienić', async () => {
    const { agent, goalId } = await goalWithPastDeadline()

    const res = await agent.patch(`/api/goals/${goalId}`).send({ status: 'archived' })

    expect(res.status).toBe(200)
    expect((await agent.get('/api/goals')).body).toEqual([])
    const again = await agent.patch(`/api/goals/${goalId}`).send({ status: 'completed' })
    expect(again.status).toBe(409)
    expect(again.body).toEqual({ error: 'Ten cel jest zarchiwizowany' })
  })

  it('ukończony cel można zarchiwizować, ale nie przedłużyć', async () => {
    const { agent, goalId } = await goalWithPastDeadline()
    await agent.patch(`/api/goals/${goalId}`).send({ status: 'completed' })

    const extend = await agent
      .patch(`/api/goals/${goalId}`)
      .send({ targetDate: addYears(todayInAppZone(), 1) })
    const archive = await agent.patch(`/api/goals/${goalId}`).send({ status: 'archived' })

    expect(extend.status).toBe(409)
    expect(extend.body).toEqual({ error: 'Ten cel jest już zakończony' })
    expect(archive.status).toBe(200)
  })

  it('cudzy cel daje 404, błędne pola 400', async () => {
    const { goalId } = await goalWithPastDeadline()
    const { agent: stranger } = await loggedInAgent('obcy@secretgoals.pl')
    const { agent } = await loggedInAgent('trzeci@secretgoals.pl')
    const own = await agent.post('/api/goals').send({ title: 'X' })

    expect((await stranger.patch(`/api/goals/${goalId}`).send({ status: 'archived' })).status).toBe(
      404
    )
    const bad = await agent.patch(`/api/goals/${own.body.id}`).send({})
    expect(bad.status).toBe(400)
    expect(bad.body.fields).toEqual({ status: 'Wybierz, co zrobić z celem' })
  })
})

describe('DELETE /api/goals/:id', () => {
  it('trwale usuwa cel wraz z wpisami postępu, postami oraz cudzymi komentarzami i wsparciem', async () => {
    const { agent } = await loggedInAgent()
    const supporter = await loggedInAgent('kibic-delete@secretgoals.pl')
    const created = await agent.post('/api/goals').send(validGoal)
    const goalId = created.body.id as string
    await agent.post(`/api/goals/${goalId}/progress`).send({ note: 'Pierwszy trening' })
    const post = await prisma.post.findFirstOrThrow({ where: { goalId } })
    await prisma.comment.create({
      data: { postId: post.id, authorId: supporter.userId, content: 'Trzymam kciuki!' },
    })
    await prisma.support.create({ data: { postId: post.id, userId: supporter.userId } })

    expect(await prisma.progressEntry.count({ where: { goalId } })).toBe(1)
    expect(await prisma.post.count({ where: { goalId } })).toBeGreaterThan(0)
    expect(await prisma.comment.count({ where: { postId: post.id } })).toBe(1)
    expect(await prisma.support.count({ where: { postId: post.id } })).toBe(1)

    const res = await agent.delete(`/api/goals/${goalId}`)

    expect(res.status).toBe(204)
    expect((await agent.get('/api/goals')).body).toEqual([])
    expect(await prisma.goal.findUnique({ where: { id: goalId } })).toBeNull()
    expect(await prisma.progressEntry.count({ where: { goalId } })).toBe(0)
    expect(await prisma.post.count({ where: { goalId } })).toBe(0)
    expect(await prisma.comment.count({ where: { postId: post.id } })).toBe(0)
    expect(await prisma.support.count({ where: { postId: post.id } })).toBe(0)
  })

  it('usuwa również ukończony cel', async () => {
    const { agent, goalId } = await goalWithPastDeadline()
    await agent.patch(`/api/goals/${goalId}`).send({ status: 'completed' })

    const res = await agent.delete(`/api/goals/${goalId}`)

    expect(res.status).toBe(204)
    expect(await prisma.goal.findUnique({ where: { id: goalId } })).toBeNull()
  })

  it('usuwa również zarchiwizowany cel', async () => {
    const { agent, goalId } = await goalWithPastDeadline()
    await agent.patch(`/api/goals/${goalId}`).send({ status: 'archived' })

    const res = await agent.delete(`/api/goals/${goalId}`)

    expect(res.status).toBe(204)
    expect(await prisma.goal.findUnique({ where: { id: goalId } })).toBeNull()
  })

  it('równoczesne podwójne usunięcie zwraca 204 i 404 zamiast błędu serwera', async () => {
    const { agent } = await loggedInAgent()
    const created = await agent.post('/api/goals').send(validGoal)
    const goalId = created.body.id as string

    const [first, second] = await Promise.all([
      agent.delete(`/api/goals/${goalId}`),
      agent.delete(`/api/goals/${goalId}`),
    ])

    expect(new Set([first.status, second.status])).toEqual(new Set([204, 404]))
    expect(await prisma.goal.findUnique({ where: { id: goalId } })).toBeNull()
  })

  it('cudzy albo nieistniejący cel daje 404, bez logowania 401', async () => {
    const owner = await loggedInAgent()
    const created = await owner.agent.post('/api/goals').send(validGoal)
    const other = await loggedInAgent('inny-delete@secretgoals.pl')

    const foreign = await other.agent.delete(`/api/goals/${created.body.id}`)
    const missing = await owner.agent.delete('/api/goals/nie-ma-takiego')
    const unauth = await request(app).delete(`/api/goals/${created.body.id}`)

    expect(foreign.status).toBe(404)
    expect(foreign.body).toEqual({ error: 'Nie znaleziono celu' })
    expect(missing.status).toBe(404)
    expect(unauth.status).toBe(401)
    expect(await prisma.goal.findUnique({ where: { id: created.body.id } })).not.toBeNull()
  })
})
