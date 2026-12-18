import request from 'supertest'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { app, loggedInAgent, prisma, resetDatabase } from './helpers.js'
import { createGoal, createGuide } from './communityHelpers.js'

beforeEach(resetDatabase)
afterAll(() => prisma.$disconnect())

async function setup() {
  const a = (await loggedInAgent('a@secretgoals.pl')).agent
  const b = (await loggedInAgent('b@secretgoals.pl')).agent
  const goal = await createGoal(b)
  return { a, b, ...goal, postId: goal.postId! }
}

describe('„Wspieram” (US04)', () => {
  it('POST dodaje wsparcie, ponowny POST nic nie psuje', async () => {
    const { a, postId } = await setup()

    const first = await a.post(`/api/posts/${postId}/support`)
    const second = await a.post(`/api/posts/${postId}/support`)

    expect(first.status).toBe(200)
    expect(first.body).toEqual({ supportCount: 1, supportedByMe: true })
    expect(second.body).toEqual({ supportCount: 1, supportedByMe: true })
    expect(await prisma.support.count()).toBe(1)
  })

  it('DELETE cofa wsparcie, ponowny DELETE też daje sukces', async () => {
    const { a, postId } = await setup()
    await a.post(`/api/posts/${postId}/support`)

    const first = await a.delete(`/api/posts/${postId}/support`)
    const second = await a.delete(`/api/posts/${postId}/support`)

    expect(first.body).toEqual({ supportCount: 0, supportedByMe: false })
    expect(second.status).toBe(200)
    expect(second.body).toEqual({ supportCount: 0, supportedByMe: false })
  })

  it('liczy wsparcie wielu osób i pokazuje supportedByMe w feedzie', async () => {
    const { a, b, postId } = await setup()
    const c = (await loggedInAgent('c@secretgoals.pl')).agent
    await a.post(`/api/posts/${postId}/support`)
    const res = await c.post(`/api/posts/${postId}/support`)

    const feedA = await a.get('/api/feed')
    const feedB = await b.get('/api/feed')

    expect(res.body).toEqual({ supportCount: 2, supportedByMe: true })
    expect(feedA.body.items[0]).toMatchObject({ supportCount: 2, supportedByMe: true })
    expect(feedB.body.items[0]).toMatchObject({ supportCount: 2, supportedByMe: false })
  })

  it('można wesprzeć poradnik zespołu', async () => {
    const { a } = await setup()
    const guideId = await createGuide()

    const res = await a.post(`/api/posts/${guideId}/support`)

    expect(res.body).toEqual({ supportCount: 1, supportedByMe: true })
  })

  it('własnego wpisu nie da się wesprzeć', async () => {
    const { b, postId } = await setup()

    const res = await b.post(`/api/posts/${postId}/support`)

    expect(res.status).toBe(403)
    expect(res.body.error).toBe('Nie możesz wspierać własnego wpisu')
  })

  it('wpis zarchiwizowanego celu albo nieistniejący daje 404', async () => {
    const { a, b, goalId, postId } = await setup()
    await b.patch(`/api/goals/${goalId}`).send({ status: 'archived' })

    expect((await a.post(`/api/posts/${postId}/support`)).status).toBe(404)
    expect((await a.delete(`/api/posts/${postId}/support`)).status).toBe(404)
    expect((await a.post('/api/posts/nie-ma/support')).status).toBe(404)
  })

  it('wymaga zalogowania', async () => {
    const { postId } = await setup()

    expect((await request(app).post(`/api/posts/${postId}/support`)).status).toBe(401)
  })
})

describe('„Wspieram” przy równoczesnych kliknięciach', () => {
  it('dwa równoległe POST dają jedno wsparcie i żadnego błędu', async () => {
    const a = (await loggedInAgent('a@secretgoals.pl')).agent
    const b = (await loggedInAgent('b@secretgoals.pl')).agent
    const { postId } = await createGoal(b)

    const results = await Promise.all([
      a.post(`/api/posts/${postId}/support`),
      a.post(`/api/posts/${postId}/support`),
    ])

    expect(results.map((r) => r.status)).toEqual([200, 200])
    expect(await prisma.support.count()).toBe(1)
  })
})
