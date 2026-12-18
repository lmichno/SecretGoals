import request from 'supertest'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { app, loggedInAgent, prisma, resetDatabase } from './helpers.js'
import { createGoal } from './communityHelpers.js'

beforeEach(resetDatabase)
afterAll(() => prisma.$disconnect())

/** b jest autorem wpisu, a i c komentują */
async function setup() {
  const a = (await loggedInAgent('a@secretgoals.pl')).agent
  const b = (await loggedInAgent('b@secretgoals.pl')).agent
  const c = (await loggedInAgent('c@secretgoals.pl')).agent
  const goal = await createGoal(b)
  return { a, b, c, goalId: goal.goalId, postId: goal.postId! }
}

describe('Komentarze (US04)', () => {
  it('scenariusz 1: zapisuje komentarz i pokazuje go pod wpisem innym osobom', async () => {
    const { a, c, postId } = await setup()

    const created = await a.post(`/api/posts/${postId}/comments`).send({ content: ' Dasz radę! ' })
    const seenByC = await c.get(`/api/posts/${postId}/comments`)

    expect(created.status).toBe(201)
    expect(created.body).toMatchObject({
      id: expect.any(String),
      content: 'Dasz radę!',
      author: { alias: expect.any(String) },
      isMine: true,
      canDelete: true,
    })
    expect(created.body.author).not.toHaveProperty('id')
    expect(seenByC.body.items).toEqual([{ ...created.body, isMine: false, canDelete: false }])
    expect(seenByC.body.nextCursor).toBeNull()
  })

  it('scenariusz 2: pusty komentarz nie zostaje opublikowany', async () => {
    const { a, postId } = await setup()

    const res = await a.post(`/api/posts/${postId}/comments`).send({ content: '   ' })

    expect(res.status).toBe(400)
    expect(res.body).toEqual({
      error: 'Popraw zaznaczone pola',
      fields: { content: 'Wpisz treść komentarza' },
    })
    expect(await prisma.comment.count()).toBe(0)
  })

  it('za długi komentarz daje 400', async () => {
    const { a, postId } = await setup()

    const res = await a.post(`/api/posts/${postId}/comments`).send({ content: 'x'.repeat(501) })

    expect(res.status).toBe(400)
    expect(res.body.fields.content).toBe('Komentarz może mieć najwyżej 500 znaków')
  })

  it('lista od najstarszych ze stronicowaniem', async () => {
    const { a, c, postId } = await setup()
    for (const content of ['1', '2', '3']) {
      await (content === '2' ? c : a).post(`/api/posts/${postId}/comments`).send({ content })
    }

    const first = await a.get(`/api/posts/${postId}/comments?limit=2`)
    const second = await a.get(
      `/api/posts/${postId}/comments?limit=2&cursor=${first.body.nextCursor}`
    )

    expect(first.body.items.map((x: { content: string }) => x.content)).toEqual(['1', '2'])
    expect(second.body.items.map((x: { content: string }) => x.content)).toEqual(['3'])
    expect(second.body.nextCursor).toBeNull()
    expect((await a.get(`/api/posts/${postId}/comments?cursor=nie-ma`)).status).toBe(400)
  })

  it('autor wpisu widzi canDelete przy cudzych komentarzach', async () => {
    const { a, b, postId } = await setup()
    await a.post(`/api/posts/${postId}/comments`).send({ content: 'Hej' })

    const res = await b.get(`/api/posts/${postId}/comments`)

    expect(res.body.items[0]).toMatchObject({ isMine: false, canDelete: true })
  })

  it('usuwa autor komentarza i autor wpisu, inni dostają 403', async () => {
    const { a, b, c, postId } = await setup()
    const one = await a.post(`/api/posts/${postId}/comments`).send({ content: 'Jeden' })
    const two = await a.post(`/api/posts/${postId}/comments`).send({ content: 'Dwa' })

    const byOther = await c.delete(`/api/posts/${postId}/comments/${one.body.id}`)
    const byAuthor = await a.delete(`/api/posts/${postId}/comments/${one.body.id}`)
    const byPostAuthor = await b.delete(`/api/posts/${postId}/comments/${two.body.id}`)

    expect(byOther.status).toBe(403)
    expect(byAuthor.status).toBe(204)
    expect(byPostAuthor.status).toBe(204)
    expect(await prisma.comment.count()).toBe(0)
  })

  it('nieistniejący komentarz albo komentarz spod innego wpisu daje 404', async () => {
    const { a, b, postId } = await setup()
    const other = await createGoal(b, { title: 'Inny cel' })
    const comment = await a.post(`/api/posts/${other.postId}/comments`).send({ content: 'Tu' })

    expect((await a.delete(`/api/posts/${postId}/comments/nie-ma`)).status).toBe(404)
    expect((await a.delete(`/api/posts/${postId}/comments/${comment.body.id}`)).status).toBe(404)
  })

  it('niewidoczny wpis daje 404 dla listy, dodania i usuwania', async () => {
    const { a, b, goalId, postId } = await setup()
    const comment = await a.post(`/api/posts/${postId}/comments`).send({ content: 'Hej' })
    await b.patch(`/api/goals/${goalId}`).send({ status: 'archived' })

    expect((await a.get(`/api/posts/${postId}/comments`)).status).toBe(404)
    expect((await a.post(`/api/posts/${postId}/comments`).send({ content: 'x' })).status).toBe(404)
    expect((await a.delete(`/api/posts/${postId}/comments/${comment.body.id}`)).status).toBe(404)
  })

  it('liczniki w feedzie zgadzają się po usunięciu komentarza i cofnięciu wsparcia', async () => {
    const { a, c, postId } = await setup()
    const one = await a.post(`/api/posts/${postId}/comments`).send({ content: 'Jeden' })
    await c.post(`/api/posts/${postId}/comments`).send({ content: 'Dwa' })
    await a.post(`/api/posts/${postId}/support`)
    await c.post(`/api/posts/${postId}/support`)

    await a.delete(`/api/posts/${postId}/comments/${one.body.id}`)
    await a.delete(`/api/posts/${postId}/support`)
    const feed = await a.get('/api/feed')

    expect(feed.body.items[0]).toMatchObject({
      commentCount: 1,
      supportCount: 1,
      supportedByMe: false,
    })
  })

  it('wymaga zalogowania', async () => {
    const { postId } = await setup()
    expect((await request(app).get(`/api/posts/${postId}/comments`)).status).toBe(401)
  })
})
