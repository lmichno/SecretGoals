import request from 'supertest'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { addDays, dayToDate, todayInAppZone } from '../src/domain/days.js'
import { app, loggedInAgent, prisma, resetDatabase } from './helpers.js'
import { createGoal, type Agent } from './communityHelpers.js'

beforeEach(resetDatabase)
afterAll(() => prisma.$disconnect())

/** Konto A z celem i konto B z publicznym celem w tej samej kategorii, z dzisiejszym postępem */
async function setup(
  peerGoal: Record<string, unknown> = {},
  progress: Record<string, unknown> = { kind: 'done' }
) {
  const a = (await loggedInAgent('a@secretgoals.pl')).agent
  const { agent: b, userId: peerId } = await loggedInAgent('b@secretgoals.pl')
  const mine = await createGoal(a)
  const peer = await createGoal(b, { title: 'Rzucam e-papierosa', ...peerGoal })
  await addProgress(b, peer.goalId, progress)
  return { a, b, peerId, goalId: mine.goalId, peerGoalId: peer.goalId, peerPostId: peer.postId }
}

async function addProgress(agent: Agent, goalId: string, body: Record<string, unknown>) {
  const res = await agent.post(`/api/goals/${goalId}/progress`).send(body)
  if (res.status !== 201) {
    throw new Error(`Postęp w teście: ${res.status} ${JSON.stringify(res.body)}`)
  }
}

const getPeer = (agent: Agent, goalId: string) => agent.get(`/api/goals/${goalId}/peer`)

describe('GET /api/goals/:id/peer (US05)', () => {
  it('zwraca wpis celu rówieśnika z aliasem i postępem', async () => {
    const { a, peerId, goalId, peerGoalId, peerPostId } = await setup()
    const { alias } = await prisma.user.findUniqueOrThrow({ where: { id: peerId } })

    const res = await getPeer(a, goalId)

    expect(res.status).toBe(200)
    expect(res.body.post).toMatchObject({
      id: peerPostId,
      type: 'goal',
      author: { alias },
      isMine: false,
      goal: { id: peerGoalId, title: 'Rzucam e-papierosa', stats: { currentStreak: 1 } },
      supportCount: 0,
      supportedByMe: false,
    })
    expect(res.body.latestNote).toBeNull()
    expect(JSON.stringify(res.body)).not.toContain('b@secretgoals.pl')
    expect(JSON.stringify(res.body)).not.toContain(peerId)
  })

  it('dokłada ostatnią udostępnioną notatkę', async () => {
    const { a, goalId } = await setup(
      {},
      { kind: 'done', note: 'Kawa bez papierosa', shareNote: true }
    )

    const res = await getPeer(a, goalId)

    expect(res.body.latestNote).toEqual({
      content: 'Kawa bez papierosa',
      createdAt: expect.any(String),
    })
  })

  it('nie zdradza notatki, której autor nie udostępnił', async () => {
    const { a, goalId } = await setup(
      {},
      { kind: 'done', note: 'Tylko dla mnie', shareNote: false }
    )

    const res = await getPeer(a, goalId)

    expect(res.status).toBe(200)
    expect(JSON.stringify(res.body)).not.toContain('Tylko dla mnie')
  })

  it('pomija tekst kamienia milowego, gdy autor ukrył kamienie milowe', async () => {
    const { a, peerId, goalId, peerGoalId } = await setup()
    await prisma.post.create({
      data: {
        type: 'milestone',
        milestone: 'streak_7',
        authorId: peerId,
        goalId: peerGoalId,
        content: 'Tydzień!',
      },
    })

    expect((await getPeer(a, goalId)).body.latestNote).toMatchObject({ content: 'Tydzień!' })

    await prisma.user.update({ where: { id: peerId }, data: { showMilestones: false } })
    expect((await getPeer(a, goalId)).body.latestNote).toBeNull()
  })

  it('po „Wspieram” ten sam rówieśnik wraca z supportedByMe (sc. 2)', async () => {
    const { a, goalId, peerPostId } = await setup()
    const first = await getPeer(a, goalId)

    const support = await a.post(`/api/posts/${first.body.post.id}/support`)
    const second = await getPeer(a, goalId)

    expect(support.body).toEqual({ supportCount: 1, supportedByMe: true })
    expect(second.body.post).toMatchObject({
      id: peerPostId,
      supportCount: 1,
      supportedByMe: true,
    })
  })

  it('woli cel tego samego typu', async () => {
    const { a, goalId, peerGoalId } = await setup()
    for (const n of [1, 2, 3]) {
      const other = (await loggedInAgent(`inny${n}@secretgoals.pl`)).agent
      const goal = await createGoal(other, { type: 'weekly_count', targetValue: 3 })
      await addProgress(other, goal.goalId, { kind: 'session' })
    }

    expect((await getPeer(a, goalId)).body.post.goal.id).toBe(peerGoalId)
  })

  it('bierze inny typ z tej samej kategorii, gdy nie ma takiego samego', async () => {
    const { a, goalId, peerGoalId } = await setup(
      { type: 'weekly_count', targetValue: 3 },
      { kind: 'session' }
    )

    expect((await getPeer(a, goalId)).body.post.goal.id).toBe(peerGoalId)
  })
})

describe('GET /api/goals/:id/peer: kto nie pasuje (204)', () => {
  it('mój własny inny cel z tej kategorii', async () => {
    const { agent } = await loggedInAgent()
    const { goalId } = await createGoal(agent)
    const other = await createGoal(agent, { title: 'Drugi' })
    await addProgress(agent, other.goalId, { kind: 'done' })

    const res = await getPeer(agent, goalId)

    expect(res.status).toBe(204)
    expect(res.text).toBe('')
  })

  it('cel z innej kategorii', async () => {
    const { a, goalId } = await setup({ category: 'sport' })
    expect((await getPeer(a, goalId)).status).toBe(204)
  })

  it('cel prywatny', async () => {
    const { a, goalId } = await setup({ isPublic: false })
    expect((await getPeer(a, goalId)).status).toBe(204)
  })

  it.each(['completed', 'archived'])('cel w stanie %s', async (status) => {
    const { a, b, goalId, peerGoalId } = await setup()
    await b.patch(`/api/goals/${peerGoalId}`).send({ status })
    expect((await getPeer(a, goalId)).status).toBe(204)
  })

  it('autor, który ukrył się w „Podobnych celach”', async () => {
    const { a, peerId, goalId } = await setup()
    await prisma.user.update({ where: { id: peerId }, data: { hideInSimilar: true } })
    expect((await getPeer(a, goalId)).status).toBe(204)
  })

  it('cel bez wpisu postępu w ostatnich 7 dniach', async () => {
    const { a, goalId, peerGoalId } = await setup()
    const setDay = (n: number) =>
      prisma.progressEntry.updateMany({
        where: { goalId: peerGoalId },
        data: { day: dayToDate(addDays(todayInAppZone(), n)) },
      })

    await setDay(-6)
    expect((await getPeer(a, goalId)).status).toBe(200)
    await setDay(-7)
    expect((await getPeer(a, goalId)).status).toBe(204)
  })
})

describe('GET /api/goals/:id/peer: dostęp', () => {
  it('cudzy albo nieistniejący cel daje 404', async () => {
    const { a, peerGoalId } = await setup()

    const foreign = await getPeer(a, peerGoalId)

    expect(foreign.status).toBe(404)
    expect(foreign.body.error).toBe('Nie znaleziono celu')
    expect((await getPeer(a, 'nie-ma')).status).toBe(404)
  })

  it('wymaga zalogowania', async () => {
    const { goalId } = await setup()
    expect((await request(app).get(`/api/goals/${goalId}/peer`)).status).toBe(401)
  })
})
