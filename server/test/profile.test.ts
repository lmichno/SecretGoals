import request from 'supertest'
import { beforeEach, describe, expect, it } from 'vitest'
import { addDays, todayInAppZone } from '../src/domain/days.js'
import { createGoal } from './communityHelpers.js'
import { app, loggedInAgent, prisma, resetDatabase } from './helpers.js'

beforeEach(resetDatabase)

/** Seria 7 dni z postem kamienia milowego; zwraca id celu */
async function goalWithMilestone(
  agent: Awaited<ReturnType<typeof loggedInAgent>>['agent'],
  userId: string
) {
  const { goalId } = await createGoal(agent)
  await prisma.post.create({
    data: { type: 'milestone', milestone: 'streak_7', authorId: userId, goalId },
  })
  return goalId
}

describe('GET /api/profile', () => {
  it('wymaga zalogowania', async () => {
    const res = await request(app).get('/api/profile')
    expect(res.status).toBe(401)
  })

  it('nowe konto: zera, domyślne ustawienia, bez e-maila i hasha', async () => {
    const { agent } = await loggedInAgent()
    const res = await agent.get('/api/profile')
    expect(res.status).toBe(200)
    expect(res.body.hasPassword).toBe(true)
    expect(res.body.settings).toEqual({ showMilestones: true, hideInSimilar: false })
    expect(res.body.stats).toEqual({
      activeGoals: 0,
      completedGoals: 0,
      longestStreakDays: 0,
      supportReceived: 0,
      supportGiven: 0,
    })
    expect(JSON.stringify(res.body)).not.toMatch(/test@secretgoals\.pl|passwordHash/)
  })

  it('liczy cele, serię, wsparcie i aktywność tylko z moich danych', async () => {
    const { agent: a } = await loggedInAgent('a@secretgoals.pl')
    const { agent: b } = await loggedInAgent('b@secretgoals.pl')
    const { goalId, postId } = await createGoal(a)
    const other = await createGoal(b, { title: 'Cudzy cel' })
    const today = todayInAppZone()
    await prisma.goal.update({
      where: { id: goalId },
      data: { createdAt: new Date(`${addDays(today, -3)}T12:00:00Z`) },
    })
    for (const day of [addDays(today, -1), today]) {
      const res = await a.post(`/api/goals/${goalId}/progress`).send({ kind: 'done', day })
      expect(res.status).toBe(201)
    }
    await b.post(`/api/goals/${other.goalId}/progress`).send({ kind: 'done', day: today })
    await b.post(`/api/posts/${postId}/support`)

    const mine = (await a.get('/api/profile')).body
    expect(mine.stats).toEqual({
      activeGoals: 1,
      completedGoals: 0,
      longestStreakDays: 2,
      supportReceived: 1,
      supportGiven: 0,
    })
    expect(mine.activity.at(-1)).toEqual({ day: today, count: 1 })
    expect((await b.get('/api/profile')).body.stats.supportGiven).toBe(1)
  })
})

describe('PATCH /api/profile/alias', () => {
  it('zmienia alias, a stare wpisy pokazują nowy', async () => {
    const { agent } = await loggedInAgent()
    const { postId } = await createGoal(agent)
    const { alias } = (await agent.get('/api/auth/alias')).body

    const res = await agent.patch('/api/profile/alias').send({ alias })
    expect(res.status).toBe(200)
    expect(res.body).toEqual({ alias })
    expect((await agent.get('/api/auth/me')).body.alias).toBe(alias)
    expect((await agent.get(`/api/posts/${postId}`)).body.author.alias).toBe(alias)
  })

  it.each(['Secret Goals', 'ZespolSecretGoals', 'Jan Kowalski', '', 42, undefined])(
    'odrzuca alias spoza generatora: %s',
    async (alias) => {
      const { agent } = await loggedInAgent()
      const res = await agent.patch('/api/profile/alias').send({ alias })
      expect(res.status).toBe(400)
      expect(res.body.fields.alias).toBe('Niepoprawny alias. Wylosuj nowy.')
    }
  )

  it('zajęty alias daje 409', async () => {
    const { agent } = await loggedInAgent()
    await prisma.user.create({ data: { alias: 'CichyLis42' } })
    const res = await agent.patch('/api/profile/alias').send({ alias: 'CichyLis42' })
    expect(res.status).toBe(409)
    expect(res.body.fields.alias).toBeDefined()
  })
})

describe('PATCH /api/profile/settings', () => {
  it('showMilestones=false chowa moje kamienie milowe innym, ale nie mnie', async () => {
    const { agent: a, userId } = await loggedInAgent('a@secretgoals.pl')
    const { agent: b } = await loggedInAgent('b@secretgoals.pl')
    await goalWithMilestone(a, userId)
    const types = async (agent: typeof a, filter: string) =>
      (await agent.get(`/api/feed?filter=${filter}`)).body.items.map(
        (p: { type: string }) => p.type
      )
    expect(await types(b, 'milestones')).toEqual(['milestone'])

    const res = await a.patch('/api/profile/settings').send({ showMilestones: false })
    expect(res.status).toBe(200)
    expect(res.body).toEqual({ showMilestones: false, hideInSimilar: false })
    expect(await types(b, 'milestones')).toEqual([])
    expect(await types(b, 'all')).toEqual(['goal'])
    expect(await types(a, 'milestones')).toEqual(['milestone'])
  })

  it('hideInSimilar=true usuwa mnie z „Podobnych celów”, ale nie z „Dla Ciebie”', async () => {
    const { agent: a } = await loggedInAgent('a@secretgoals.pl')
    const { agent: b } = await loggedInAgent('b@secretgoals.pl')
    await createGoal(a)
    await createGoal(b)
    const count = async (filter: string) =>
      (await b.get(`/api/feed?filter=${filter}`)).body.items.length
    expect(await count('similar')).toBe(1)

    await a.patch('/api/profile/settings').send({ hideInSimilar: true })
    expect(await count('similar')).toBe(0)
    expect(await count('all')).toBe(2)
  })

  it.each([{}, { showMilestones: 'nie' }, { role: 'team' }])('odrzuca %j', async (body) => {
    const { agent } = await loggedInAgent()
    expect((await agent.patch('/api/profile/settings').send(body)).status).toBe(400)
  })
})

describe('POST /api/profile/password', () => {
  const change = { currentPassword: 'haslo1234', newPassword: 'noweHaslo5' }
  const login = (password: string) =>
    request(app).post('/api/auth/login').send({ email: 'test@secretgoals.pl', password })

  it('po zmianie działa tylko nowe hasło', async () => {
    const { agent } = await loggedInAgent()
    expect((await agent.post('/api/profile/password').send(change)).status).toBe(204)
    expect((await login('haslo1234')).status).toBe(401)
    expect((await login('noweHaslo5')).status).toBe(200)
  })

  it('złe obecne hasło daje 400 z polem, a hasło zostaje', async () => {
    const { agent } = await loggedInAgent()
    const res = await agent
      .post('/api/profile/password')
      .send({ ...change, currentPassword: 'zle12345' })
    expect(res.status).toBe(400)
    expect(res.body.fields.currentPassword).toBe('Obecne hasło jest nieprawidłowe')
    expect((await login('haslo1234')).status).toBe(200)
  })

  it.each([
    [{}, ['currentPassword', 'newPassword']],
    [{ ...change, newPassword: 'abc1' }, ['newPassword']],
    [{ ...change, newPassword: change.currentPassword }, ['newPassword']],
  ])('waliduje pola: %j', async (body, fields) => {
    const { agent } = await loggedInAgent()
    const res = await agent.post('/api/profile/password').send(body)
    expect(res.status).toBe(400)
    expect(Object.keys(res.body.fields)).toEqual(fields)
  })

  it('konto bez hasła (Google) dostaje 409', async () => {
    const { agent, userId } = await loggedInAgent()
    await prisma.user.update({ where: { id: userId }, data: { passwordHash: null } })
    expect((await agent.get('/api/profile')).body.hasPassword).toBe(false)
    expect((await agent.post('/api/profile/password').send(change)).status).toBe(409)
  })
})

describe('GET /api/profile/export', () => {
  it('zwraca plik z moimi danymi, bez hasha i bez cudzych treści', async () => {
    const { agent: a } = await loggedInAgent('a@secretgoals.pl')
    const { agent: b } = await loggedInAgent('b@secretgoals.pl')
    const mine = await createGoal(a, { title: 'Mój cel' })
    const other = await createGoal(b, { title: 'Cudzy cel' })
    await a.post(`/api/goals/${mine.goalId}/progress`).send({ kind: 'done', note: 'Moja notatka' })
    await a.post(`/api/posts/${other.postId}/comments`).send({ content: 'Mój komentarz' })
    await a.post(`/api/posts/${other.postId}/support`)

    const res = await a.get('/api/profile/export')
    expect(res.status).toBe(200)
    expect(res.headers['content-disposition']).toContain('secret-goals-moje-dane.json')
    expect(res.body.account.email).toBe('a@secretgoals.pl')
    expect(res.body.goals[0].title).toBe('Mój cel')
    expect(res.body.goals[0].progress[0].note).toBe('Moja notatka')
    expect(res.body.comments[0].content).toBe('Mój komentarz')
    expect(res.body.supports).toHaveLength(1)
    expect(res.text).not.toMatch(/Cudzy cel|passwordHash|\$2[aby]\$|b@secretgoals/)
  })
})
