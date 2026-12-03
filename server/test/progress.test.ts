import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import request from 'supertest'
import { addDays, dayToDate, todayInAppZone } from '../src/domain/days.js'
import { app, loggedInAgent, prisma, resetDatabase } from './helpers.js'

type Agent = Awaited<ReturnType<typeof loggedInAgent>>['agent']

beforeEach(resetDatabase)
afterAll(() => prisma.$disconnect())

const today = () => todayInAppZone()
const day = (n: number) => addDays(today(), n)

async function newGoal(agent: Agent, body: Record<string, unknown> = {}) {
  const res = await agent.post('/api/goals').send({ title: 'Zero nikotyny', ...body })
  expect(res.status).toBe(201)
  return res.body.id as string
}

/** Cel "istniał" od dawna, żeby wpisy wstecz liczyły się do statystyk */
async function backdateGoal(goalId: string, days = 60) {
  await prisma.goal.update({
    where: { id: goalId },
    data: { createdAt: dayToDate(day(-days)) },
  })
}

async function seedDone(goalId: string, from: number, to: number) {
  for (let n = from; n <= to; n++) {
    await prisma.progressEntry.create({ data: { goalId, day: dayToDate(day(n)), kind: 'done' } })
  }
}

describe('POST /api/goals/:id/progress (US03)', () => {
  it('scenariusz 1: zalicza dzisiejszy dzień i odświeża statystyki celu', async () => {
    const { agent } = await loggedInAgent()
    const goalId = await newGoal(agent)

    const res = await agent.post(`/api/goals/${goalId}/progress`).send({})

    expect(res.status).toBe(201)
    expect(res.body.entry).toMatchObject({
      day: today(),
      kind: 'done',
      value: 1,
      note: null,
      isShared: false,
    })
    expect(res.body.entry).not.toHaveProperty('goalId')
    expect(res.body.goal).toMatchObject({
      id: goalId,
      stats: { currentStreak: 1, doneToday: true },
    })
    expect(res.body.events).toEqual([])
    expect(await prisma.post.count({ where: { goalId, type: { not: 'goal' } } })).toBe(0)
  })

  it('scenariusz 2: notatka zostaje prywatna, dopóki nie pokażesz jej kibicom', async () => {
    const { agent } = await loggedInAgent()
    const goalId = await newGoal(agent)

    const res = await agent.post(`/api/goals/${goalId}/progress`).send({ note: 'Ciężko o 14:00' })

    expect(res.status).toBe(201)
    expect(res.body.entry).toMatchObject({ note: 'Ciężko o 14:00', isShared: false })
    expect(await prisma.post.count({ where: { type: 'progress' } })).toBe(0)
  })

  it('notatka pokazana kibicom w celu publicznym tworzy meldunek', async () => {
    const { agent, userId } = await loggedInAgent()
    const goalId = await newGoal(agent)

    const res = await agent
      .post(`/api/goals/${goalId}/progress`)
      .send({ note: 'Kawa bez papierosa', shareNote: true })

    expect(res.body.entry.isShared).toBe(true)
    const posts = await prisma.post.findMany({ where: { type: 'progress' } })
    expect(posts).toHaveLength(1)
    expect(posts[0]).toMatchObject({
      authorId: userId,
      goalId,
      progressEntryId: res.body.entry.id,
      content: 'Kawa bez papierosa',
    })
  })

  it('w celu prywatnym notatka nigdy nie trafia do Społeczności', async () => {
    const { agent } = await loggedInAgent()
    const goalId = await newGoal(agent, { isPublic: false })

    const res = await agent
      .post(`/api/goals/${goalId}/progress`)
      .send({ note: 'Tylko dla mnie', shareNote: true })

    expect(res.body.entry.isShared).toBe(false)
    expect(await prisma.post.count()).toBe(0)
  })

  it('drugi zapis tego samego dnia w serii daje 409', async () => {
    const { agent } = await loggedInAgent()
    const goalId = await newGoal(agent)
    await agent.post(`/api/goals/${goalId}/progress`).send({})

    const res = await agent.post(`/api/goals/${goalId}/progress`).send({ kind: 'slip' })

    expect(res.status).toBe(409)
    expect(res.body).toEqual({ error: 'Ten dzień jest już zapisany' })
  })

  it('dwa równoczesne kliknięcia zapisują tylko jeden wpis', async () => {
    const { agent } = await loggedInAgent()
    const goalId = await newGoal(agent)

    const results = await Promise.all([
      agent.post(`/api/goals/${goalId}/progress`).send({}),
      agent.post(`/api/goals/${goalId}/progress`).send({}),
    ])

    expect(results.map((r) => r.status)).toEqual(expect.arrayContaining([201, 409]))
    expect(await prisma.progressEntry.count()).toBe(1)
  })

  it('licznik tygodniowy przyjmuje kilka treningów dziennie', async () => {
    const { agent } = await loggedInAgent()
    const goalId = await newGoal(agent, { type: 'weekly_count', targetValue: 3 })

    await agent.post(`/api/goals/${goalId}/progress`).send({})
    const res = await agent.post(`/api/goals/${goalId}/progress`).send({})

    expect(res.status).toBe(201)
    expect(res.body.goal.stats.thisWeekCount).toBe(2)
  })

  it('siódmy dzień serii daje kamień milowy i post powiązany z wpisem', async () => {
    const { agent, userId } = await loggedInAgent()
    const goalId = await newGoal(agent)
    await backdateGoal(goalId)
    await seedDone(goalId, -6, -1)

    const res = await agent.post(`/api/goals/${goalId}/progress`).send({})

    expect(res.status).toBe(201)
    const post = await prisma.post.findFirstOrThrow({ where: { type: 'milestone' } })
    expect(res.body.events).toEqual([{ kind: 'milestone', key: 'streak_7', postId: post.id }])
    expect(post).toMatchObject({
      authorId: userId,
      goalId,
      progressEntryId: res.body.entry.id,
      milestone: 'streak_7',
      content: null,
    })
  })

  it('notatka pokazana kibicom przy kamieniu milowym trafia do tego samego posta', async () => {
    const { agent } = await loggedInAgent()
    const goalId = await newGoal(agent)
    await backdateGoal(goalId)
    await seedDone(goalId, -6, -1)

    await agent
      .post(`/api/goals/${goalId}/progress`)
      .send({ note: 'Tydzień za mną!', shareNote: true })

    const posts = await prisma.post.findMany({ where: { type: { not: 'goal' } } })
    expect(posts).toHaveLength(1)
    expect(posts[0]).toMatchObject({ type: 'milestone', content: 'Tydzień za mną!' })
  })

  it('kamień milowy celu prywatnego jest zdarzeniem bez posta', async () => {
    const { agent } = await loggedInAgent()
    const goalId = await newGoal(agent, { isPublic: false })
    await backdateGoal(goalId)
    await seedDone(goalId, -6, -1)

    const res = await agent.post(`/api/goals/${goalId}/progress`).send({})

    expect(res.body.events).toEqual([{ kind: 'milestone', key: 'streak_7', postId: null }])
    expect(await prisma.post.count()).toBe(0)
  })

  it('cel kwotowy na 100% sam się kończy, a kolejny wpis daje 409', async () => {
    const { agent } = await loggedInAgent()
    const goalId = await newGoal(agent, { type: 'amount', targetValue: 8000 })

    const res = await agent.post(`/api/goals/${goalId}/progress`).send({ amount: 8000 })

    expect(res.status).toBe(201)
    expect(res.body.events.map((e: { key: string }) => e.key)).toEqual([
      'amount_25',
      'amount_50',
      'amount_75',
      'completed',
    ])
    expect(res.body.events.at(-1).kind).toBe('completed')
    expect(res.body.goal.status).toBe('completed')
    const goal = await prisma.goal.findUniqueOrThrow({ where: { id: goalId } })
    expect(goal.completedReason).toBe('target')

    const next = await agent.post(`/api/goals/${goalId}/progress`).send({ amount: 10 })
    expect(next.status).toBe(409)
    expect(next.body).toEqual({ error: 'Ten cel jest już zakończony' })
  })

  it('trzy wpłaty po 0,10 zł kończą cel 0,30 zł', async () => {
    const { agent } = await loggedInAgent()
    const goalId = await newGoal(agent, { type: 'amount', targetValue: 0.3 })

    await agent.post(`/api/goals/${goalId}/progress`).send({ amount: 0.1 })
    await agent.post(`/api/goals/${goalId}/progress`).send({ amount: 0.1 })
    const res = await agent.post(`/api/goals/${goalId}/progress`).send({ amount: 0.1 })

    expect(res.body.goal.status).toBe('completed')
    expect(res.body.goal.stats).toMatchObject({ total: 0.3, percent: 100 })
  })

  it('próg kwoty, który ma już post, nie dostaje drugiego', async () => {
    const { agent } = await loggedInAgent()
    const goalId = await newGoal(agent, { type: 'amount', targetValue: 1000 })
    const first = await agent.post(`/api/goals/${goalId}/progress`).send({ amount: 300 })
    // Usunięta w bazie wpłata, której post przepiął się na inny wpis: próg już był zdobyty
    const other = await prisma.progressEntry.create({
      data: { goalId, day: dayToDate(today()), kind: 'deposit', value: 1 },
    })
    await prisma.post.updateMany({
      where: { type: 'milestone' },
      data: { progressEntryId: other.id },
    })
    await prisma.progressEntry.delete({ where: { id: first.body.entry.id } })

    const res = await agent.post(`/api/goals/${goalId}/progress`).send({ amount: 300 })

    expect(res.body.events).toEqual([])
    expect(await prisma.post.count({ where: { type: 'milestone' } })).toBe(1)
  })

  it('cudzy cel daje 404', async () => {
    const { agent: owner } = await loggedInAgent()
    const goalId = await newGoal(owner)
    const { agent: stranger } = await loggedInAgent('obcy@secretgoals.pl')

    const res = await stranger.post(`/api/goals/${goalId}/progress`).send({})

    expect(res.status).toBe(404)
    expect(res.body).toEqual({ error: 'Nie znaleziono celu' })
  })

  it('błędne pola dają 400 z polami', async () => {
    const { agent } = await loggedInAgent()
    const goalId = await newGoal(agent, { type: 'amount', targetValue: 100 })

    const res = await agent.post(`/api/goals/${goalId}/progress`).send({ amount: 0 })

    expect(res.status).toBe(400)
    expect(res.body.fields).toEqual({ amount: 'Podaj kwotę większą od 0 zł' })
  })

  it('bez logowania daje 401', async () => {
    const res = await request(app).post('/api/goals/x/progress').send({})
    expect(res.status).toBe(401)
  })
})

describe('DELETE /api/goals/:id/progress/:entryId (US03)', () => {
  it('cofnięcie wpisu z kamieniem milowym usuwa wpis i post', async () => {
    const { agent } = await loggedInAgent()
    const goalId = await newGoal(agent)
    await backdateGoal(goalId)
    await seedDone(goalId, -6, -1)
    const saved = await agent
      .post(`/api/goals/${goalId}/progress`)
      .send({ note: 'Tydzień!', shareNote: true })

    const res = await agent.delete(`/api/goals/${goalId}/progress/${saved.body.entry.id}`)

    expect(res.status).toBe(200)
    expect(res.body.goal.stats).toMatchObject({ currentStreak: 6, doneToday: false })
    expect(await prisma.post.count({ where: { type: { in: ['milestone', 'progress'] } } })).toBe(0)
    expect(await prisma.progressEntry.count()).toBe(6)
  })

  it('cofnięcie wpłaty kończącej cel otwiera go ponownie i usuwa post ukończenia', async () => {
    const { agent } = await loggedInAgent()
    const goalId = await newGoal(agent, { type: 'amount', targetValue: 1000 })
    await agent.post(`/api/goals/${goalId}/progress`).send({ amount: 400 })
    const last = await agent.post(`/api/goals/${goalId}/progress`).send({ amount: 600 })
    expect(last.body.goal.status).toBe('completed')

    const res = await agent.delete(`/api/goals/${goalId}/progress/${last.body.entry.id}`)

    expect(res.body.goal.status).toBe('active')
    expect(res.body.goal.stats.percent).toBe(40)
    expect(await prisma.post.count({ where: { milestone: 'completed' } })).toBe(0)
    const goal = await prisma.goal.findUniqueOrThrow({ where: { id: goalId } })
    expect(goal.completedReason).toBeNull()
  })

  it('usunięcie starszej wpłaty z celu ukończonego automatycznie też go otwiera', async () => {
    const { agent } = await loggedInAgent()
    const goalId = await newGoal(agent, { type: 'amount', targetValue: 1000 })
    const first = await agent.post(`/api/goals/${goalId}/progress`).send({ amount: 400 })
    await agent.post(`/api/goals/${goalId}/progress`).send({ amount: 600 })

    const res = await agent.delete(`/api/goals/${goalId}/progress/${first.body.entry.id}`)

    expect(res.body.goal.status).toBe('active')
    expect(await prisma.post.count({ where: { milestone: 'completed' } })).toBe(0)
  })

  it('cel zakończony ręcznie po usunięciu wpisu zostaje zakończony', async () => {
    const { agent } = await loggedInAgent()
    const goalId = await newGoal(agent, { type: 'amount', targetValue: 1000 })
    const saved = await agent.post(`/api/goals/${goalId}/progress`).send({ amount: 400 })
    await prisma.goal.update({
      where: { id: goalId },
      data: { status: 'completed', completedReason: 'manual' },
    })

    const res = await agent.delete(`/api/goals/${goalId}/progress/${saved.body.entry.id}`)

    expect(res.status).toBe(200)
    expect(res.body.goal.status).toBe('completed')
  })

  it('wpisu celu zarchiwizowanego nie można usunąć', async () => {
    const { agent } = await loggedInAgent()
    const goalId = await newGoal(agent)
    const saved = await agent.post(`/api/goals/${goalId}/progress`).send({})
    await prisma.goal.update({ where: { id: goalId }, data: { status: 'archived' } })

    const res = await agent.delete(`/api/goals/${goalId}/progress/${saved.body.entry.id}`)

    expect(res.status).toBe(409)
    expect(res.body).toEqual({ error: 'Ten cel jest zarchiwizowany' })
  })

  it('wpis innego celu pod ścieżką mojego celu daje 404', async () => {
    const { agent } = await loggedInAgent()
    const mine = await newGoal(agent)
    const other = await newGoal(agent, { title: 'Czytanie' })
    const saved = await agent.post(`/api/goals/${other}/progress`).send({})

    const res = await agent.delete(`/api/goals/${mine}/progress/${saved.body.entry.id}`)

    expect(res.status).toBe(404)
    expect(res.body).toEqual({ error: 'Nie znaleziono wpisu' })
    expect(await prisma.progressEntry.count()).toBe(1)
  })

  it('wpisu z cudzego celu nie można usunąć', async () => {
    const { agent: owner } = await loggedInAgent()
    const goalId = await newGoal(owner)
    const saved = await owner.post(`/api/goals/${goalId}/progress`).send({})
    const { agent: stranger } = await loggedInAgent('obcy@secretgoals.pl')

    const res = await stranger.delete(`/api/goals/${goalId}/progress/${saved.body.entry.id}`)

    expect(res.status).toBe(404)
    expect(res.body).toEqual({ error: 'Nie znaleziono celu' })
  })
})

describe('GET /api/goals/:id/progress (US03)', () => {
  it('scenariusz 2: historia pokazuje wpisy z notatkami od najnowszych, stronami po 30', async () => {
    const { agent } = await loggedInAgent()
    const goalId = await newGoal(agent, { type: 'weekly_count', targetValue: 7 })
    await backdateGoal(goalId)
    for (let i = 0; i < 35; i++) {
      await prisma.progressEntry.create({
        data: {
          goalId,
          day: dayToDate(day(-34 + i)),
          kind: 'session',
          note: i === 34 ? 'Najnowszy trening' : null,
        },
      })
    }

    const first = await agent.get(`/api/goals/${goalId}/progress`)

    expect(first.status).toBe(200)
    expect(first.body.items).toHaveLength(30)
    expect(first.body.items[0]).toMatchObject({ day: today(), note: 'Najnowszy trening' })
    expect(first.body.nextCursor).toEqual(expect.any(String))

    const second = await agent.get(`/api/goals/${goalId}/progress?cursor=${first.body.nextCursor}`)

    expect(second.body.items).toHaveLength(5)
    expect(second.body.items.at(-1).day).toBe(day(-34))
    expect(second.body.nextCursor).toBeNull()
  })

  it('historia cudzego celu daje 404', async () => {
    const { agent: owner } = await loggedInAgent()
    const goalId = await newGoal(owner)
    const { agent: stranger } = await loggedInAgent('obcy@secretgoals.pl')

    const res = await stranger.get(`/api/goals/${goalId}/progress`)

    expect(res.status).toBe(404)
  })
})

describe('poprawki po przeglądzie (US03)', () => {
  it('usunięcie i ponowne uzupełnienie dnia w serii nie daje drugiego posta tego samego progu', async () => {
    const { agent } = await loggedInAgent()
    const goalId = await newGoal(agent)
    await backdateGoal(goalId)
    await seedDone(goalId, -6, -2)
    const yesterday = await agent.post(`/api/goals/${goalId}/progress`).send({ day: day(-1) })
    expect(yesterday.body.events).toEqual([])
    const todaySave = await agent.post(`/api/goals/${goalId}/progress`).send({})
    expect(todaySave.body.events.map((e: { key: string }) => e.key)).toEqual(['streak_7'])

    await agent.delete(`/api/goals/${goalId}/progress/${yesterday.body.entry.id}`)
    const again = await agent.post(`/api/goals/${goalId}/progress`).send({ day: day(-1) })

    expect(again.body.events).toEqual([])
    expect(await prisma.post.count({ where: { milestone: 'streak_7' } })).toBe(1)
  })

  it('usunięcie wcześniejszej wpłaty zostawia posty progów, które nadal są osiągnięte', async () => {
    const { agent } = await loggedInAgent()
    const goalId = await newGoal(agent, { type: 'amount', targetValue: 100 })
    const first = await agent.post(`/api/goals/${goalId}/progress`).send({ amount: 50 })
    await agent.post(`/api/goals/${goalId}/progress`).send({ amount: 200 })

    const res = await agent.delete(`/api/goals/${goalId}/progress/${first.body.entry.id}`)

    expect(res.body.goal.status).toBe('completed')
    const posts = await prisma.post.findMany({ where: { type: 'milestone' } })
    expect(posts).toHaveLength(4)
    expect(posts.map((p) => p.milestone)).toEqual(
      expect.arrayContaining(['amount_25', 'amount_50', 'amount_75', 'completed'])
    )
    for (const post of posts) expect(post.progressEntryId).not.toBe(first.body.entry.id)
  })

  it('przepięty post progu traci notatkę usuniętego wpisu', async () => {
    const { agent } = await loggedInAgent()
    const goalId = await newGoal(agent, { type: 'amount', targetValue: 100 })
    const first = await agent
      .post(`/api/goals/${goalId}/progress`)
      .send({ amount: 30, note: 'Pierwsza rata!', shareNote: true })
    await agent.post(`/api/goals/${goalId}/progress`).send({ amount: 30 })

    await agent.delete(`/api/goals/${goalId}/progress/${first.body.entry.id}`)

    const post = await prisma.post.findFirstOrThrow({ where: { milestone: 'amount_25' } })
    expect(post.content).toBeNull()
  })

  it('usunięcie wpłaty, po którym próg nie jest już osiągnięty, usuwa jego post', async () => {
    const { agent } = await loggedInAgent()
    const goalId = await newGoal(agent, { type: 'amount', targetValue: 100 })
    await agent.post(`/api/goals/${goalId}/progress`).send({ amount: 30 })
    const second = await agent.post(`/api/goals/${goalId}/progress`).send({ amount: 30 })

    await agent.delete(`/api/goals/${goalId}/progress/${second.body.entry.id}`)

    const keys = (await prisma.post.findMany({ where: { type: 'milestone' } })).map(
      (p) => p.milestone
    )
    expect(keys).toEqual(['amount_25'])
  })
})
