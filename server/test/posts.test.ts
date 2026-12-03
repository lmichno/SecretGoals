import request from 'supertest'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { app, loggedInAgent, prisma, resetDatabase } from './helpers.js'

type Agent = Awaited<ReturnType<typeof loggedInAgent>>['agent']

beforeEach(resetDatabase)
afterAll(() => prisma.$disconnect())

/** Publiczny cel kwotowy ukończony jedną wpłatą: daje posty amount_25…completed */
async function completedGoal(agent: Agent) {
  const goal = await agent
    .post('/api/goals')
    .send({ title: 'Poduszka finansowa', type: 'amount', targetValue: 1000 })
  const res = await agent.post(`/api/goals/${goal.body.id}/progress`).send({ amount: 1000 })
  const events = res.body.events as { key: string; postId: string }[]
  return {
    goalId: goal.body.id as string,
    milestoneId: events[0]!.postId,
    completedId: events.at(-1)!.postId,
  }
}

describe('PATCH /api/posts/:id ("Pochwal się społeczności", US03)', () => {
  it('ustawia i zmienia tekst posta kamienia milowego', async () => {
    const { agent } = await loggedInAgent()
    const { milestoneId } = await completedGoal(agent)

    const first = await agent
      .patch(`/api/posts/${milestoneId}`)
      .send({ content: '  Ćwierć za mną!  ' })
    const second = await agent.patch(`/api/posts/${milestoneId}`).send({ content: 'Już 25%' })

    expect(first.status).toBe(200)
    expect(first.body).toEqual({
      id: milestoneId,
      milestone: 'amount_25',
      content: 'Ćwierć za mną!',
    })
    expect(second.body.content).toBe('Już 25%')
  })

  it('tekst można dodać też do posta ukończenia celu', async () => {
    const { agent } = await loggedInAgent()
    const { completedId } = await completedGoal(agent)

    const res = await agent.patch(`/api/posts/${completedId}`).send({ content: 'Spłacone!' })

    expect(res.body).toMatchObject({ milestone: 'completed', content: 'Spłacone!' })
  })

  it('pusty tekst usuwa treść', async () => {
    const { agent } = await loggedInAgent()
    const { milestoneId } = await completedGoal(agent)

    const res = await agent.patch(`/api/posts/${milestoneId}`).send({ content: '   ' })

    expect(res.body.content).toBeNull()
  })

  it('zbyt długi albo nietekstowy wpis daje 400', async () => {
    const { agent } = await loggedInAgent()
    const { milestoneId } = await completedGoal(agent)

    const long = await agent.patch(`/api/posts/${milestoneId}`).send({ content: 'a'.repeat(501) })
    const number = await agent.patch(`/api/posts/${milestoneId}`).send({ content: 5 })

    expect(long.status).toBe(400)
    expect(long.body.fields).toEqual({ content: 'Wpis może mieć najwyżej 500 znaków' })
    expect(number.body.fields).toEqual({ content: 'Wpis musi być tekstem' })
  })

  it('post celu i cudzy kamień milowy dają 404', async () => {
    const { agent } = await loggedInAgent()
    const { goalId, milestoneId } = await completedGoal(agent)
    const goalPost = await prisma.post.findFirstOrThrow({ where: { goalId, type: 'goal' } })
    const { agent: stranger } = await loggedInAgent('obcy@secretgoals.pl')

    const own = await agent.patch(`/api/posts/${goalPost.id}`).send({ content: 'x' })
    const foreign = await stranger.patch(`/api/posts/${milestoneId}`).send({ content: 'x' })

    expect(own.status).toBe(404)
    expect(foreign.status).toBe(404)
    expect(foreign.body).toEqual({ error: 'Nie znaleziono wpisu' })
  })

  it('bez logowania daje 401', async () => {
    expect((await request(app).patch('/api/posts/x').send({ content: 'x' })).status).toBe(401)
  })
})
