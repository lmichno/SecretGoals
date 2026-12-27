import request from 'supertest'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { app, loggedInAgent, prisma, resetDatabase } from './helpers.js'
import { createGoal, createGuide } from './communityHelpers.js'

beforeEach(resetDatabase)
afterAll(() => prisma.$disconnect())

async function twoUsers() {
  const a = await loggedInAgent('a@secretgoals.pl')
  const b = await loggedInAgent('b@secretgoals.pl')
  return { a: a.agent, b: b.agent }
}

describe('GET /api/feed (US04)', () => {
  it('wymaga zalogowania', async () => {
    const res = await request(app).get('/api/feed')
    expect(res.status).toBe(401)
  })

  it('pokazuje publiczne cele wszystkich od najnowszych, z isMine', async () => {
    const { a, b } = await twoUsers()
    const first = await createGoal(a, { title: 'Cel A' })
    const second = await createGoal(b, { title: 'Cel B' })

    const res = await a.get('/api/feed')

    expect(res.status).toBe(200)
    expect(res.body.items.map((p: { id: string }) => p.id)).toEqual([second.postId, first.postId])
    expect(res.body.items[0]).toMatchObject({ isMine: false, goal: { title: 'Cel B' } })
    expect(res.body.items[1]).toMatchObject({ isMine: true, goal: { title: 'Cel A' } })
    expect(res.body.nextCursor).toBeNull()
  })

  it('zwraca pełny obiekt wpisu bez danych logowania', async () => {
    const { a, b } = await twoUsers()
    const { goalId } = await createGoal(b, { title: 'Codziennie bez papierosa' })
    await b
      .post(`/api/goals/${goalId}/progress`)
      .send({ note: 'Kawa bez papierosa', shareNote: true })

    const res = await a.get('/api/feed')
    const progress = res.body.items[0]

    expect(progress).toMatchObject({
      type: 'progress',
      milestone: null,
      content: 'Kawa bez papierosa',
      author: { alias: expect.any(String), isOfficial: false },
      isMine: false,
      goal: {
        id: goalId,
        title: 'Codziennie bez papierosa',
        category: 'nalog',
        type: 'daily_streak',
        status: 'active',
        stats: { currentStreak: 1, longestStreak: 1, total: null, percent: null },
      },
      entry: { kind: 'done', value: 1, day: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) },
      supportCount: 0,
      commentCount: 0,
      supportedByMe: false,
    })
    const json = JSON.stringify(res.body)
    expect(json).not.toContain('b@secretgoals.pl')
    expect(progress.author).not.toHaveProperty('id')
    expect(progress.goal.stats).not.toHaveProperty('daysToFill')
  })

  it('nie pokazuje wpisów prywatnych ani zarchiwizowanych celów', async () => {
    const { a, b } = await twoUsers()
    await createGoal(b, { title: 'Prywatny', isPublic: false })
    const archived = await createGoal(b, { title: 'Do archiwum' })
    await b.patch(`/api/goals/${archived.goalId}`).send({ status: 'archived' })

    const res = await a.get('/api/feed')

    expect(res.body.items).toEqual([])
  })

  it('pokazuje cel zakończony i poradnik zespołu', async () => {
    const { a } = await twoUsers()
    const goal = await createGoal(a)
    await a.patch(`/api/goals/${goal.goalId}`).send({ status: 'completed' })
    const guideId = await createGuide()

    const res = await a.get('/api/feed')

    expect(res.body.items.map((p: { id: string }) => p.id)).toEqual([guideId, goal.postId])
    expect(res.body.items[0]).toMatchObject({
      type: 'guide',
      goal: null,
      entry: null,
      author: { alias: 'Secret Goals', isOfficial: true },
      category: null,
      media: null,
    })
  })

  it('filtr similar: cudze wpisy z kategorii moich aktywnych celów', async () => {
    const { a, b } = await twoUsers()
    await createGoal(a, { category: 'sport' })
    const sport = await createGoal(b, { title: 'Bieganie', category: 'sport' })
    await createGoal(b, { title: 'Oszczędzanie', category: 'finanse' })

    const res = await a.get('/api/feed?filter=similar')

    expect(res.body.items.map((p: { id: string }) => p.id)).toEqual([sport.postId])
  })

  it('filtr similar bez aktywnych celów jest pusty', async () => {
    const { a, b } = await twoUsers()
    await createGoal(b, { category: 'sport' })
    const mine = await createGoal(a, { category: 'sport' })
    await a.patch(`/api/goals/${mine.goalId}`).send({ status: 'completed' })

    const res = await a.get('/api/feed?filter=similar')

    expect(res.status).toBe(200)
    expect(res.body).toEqual({ items: [], nextCursor: null })
  })

  it('filtry milestones i guides', async () => {
    const { a } = await twoUsers()
    const { goalId } = await createGoal(a, {
      type: 'amount',
      targetValue: 1000,
      category: 'finanse',
    })
    await a.post(`/api/goals/${goalId}/progress`).send({ amount: 250 })
    const guideId = await createGuide()

    const milestones = await a.get('/api/feed?filter=milestones')
    const guides = await a.get('/api/feed?filter=guides')

    expect(milestones.body.items).toHaveLength(1)
    expect(milestones.body.items[0]).toMatchObject({
      type: 'milestone',
      milestone: 'amount_25',
      goal: { stats: { total: 250, percent: 25 } },
      entry: { kind: 'deposit', value: 250 },
    })
    expect(guides.body.items.map((p: { id: string }) => p.id)).toEqual([guideId])
  })

  it('stronicuje kursorem bez powtórzeń', async () => {
    const { a } = await twoUsers()
    for (const title of ['1', '2', '3', '4', '5']) await createGoal(a, { title })

    const first = await a.get('/api/feed?limit=2')
    const second = await a.get(`/api/feed?limit=2&cursor=${first.body.nextCursor}`)
    const third = await a.get(`/api/feed?limit=2&cursor=${second.body.nextCursor}`)

    const titles = [first, second, third].flatMap((r) =>
      r.body.items.map((p: { goal: { title: string } }) => p.goal.title)
    )
    expect(titles).toEqual(['5', '4', '3', '2', '1'])
    expect(third.body.nextCursor).toBeNull()
  })

  it.each([
    ['nieznany filtr', '/api/feed?filter=xyz'],
    ['zły limit', '/api/feed?limit=100'],
    ['nieistniejący kursor', '/api/feed?cursor=nie-ma-takiego'],
  ])('%s daje 400', async (_name, url) => {
    const { a } = await twoUsers()
    const res = await a.get(url)
    expect(res.status).toBe(400)
    expect(res.body.error).toEqual(expect.any(String))
  })

  it('kursor spoza filtra daje 400', async () => {
    const { a } = await twoUsers()
    const goal = await createGoal(a)

    const res = await a.get(`/api/feed?filter=guides&cursor=${goal.postId}`)

    expect(res.status).toBe(400)
  })
})

describe('GET /api/posts/:id (US04)', () => {
  it('zwraca widoczny wpis tak jak w feedzie', async () => {
    const { a, b } = await twoUsers()
    const { postId } = await createGoal(b)

    const one = await a.get(`/api/posts/${postId}`)
    const feed = await a.get('/api/feed')

    expect(one.status).toBe(200)
    expect(one.body).toEqual(feed.body.items[0])
  })

  it('wpis zarchiwizowanego celu i nieistniejący dają 404', async () => {
    const { a, b } = await twoUsers()
    const { goalId, postId } = await createGoal(b)
    await b.patch(`/api/goals/${goalId}`).send({ status: 'archived' })

    expect((await a.get(`/api/posts/${postId}`)).status).toBe(404)
    expect((await a.get('/api/posts/nie-ma')).status).toBe(404)
  })
})
