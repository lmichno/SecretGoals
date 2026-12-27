import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { beforeEach, describe, expect, it } from 'vitest'
import { OFFICIAL_GUIDES, type OfficialGuide } from '../src/content/guides.js'
import {
  guideMediaRow,
  OFFICIAL_ALIAS,
  syncOfficialContent,
} from '../src/services/officialContentService.js'
import { app, loggedInAgent, prisma, resetDatabase } from './helpers.js'
import request from 'supertest'

const PUBLIC_DIR = fileURLToPath(new URL('../../client/public', import.meta.url))

const guide = (over: Partial<OfficialGuide> = {}): OfficialGuide => ({
  slug: 'test',
  category: 'sport',
  title: 'Tytuł',
  body: 'Treść',
  publishedAt: '2026-12-01T08:00:00Z',
  media: { kind: 'video', alt: 'Opis', credit: 'wideo AI' },
  ...over,
})

beforeEach(resetDatabase)

describe('ADR-025: treści oficjalnego konta', () => {
  it('poradniki mają unikalne klucze, poprawne daty i istniejące pliki', () => {
    const slugs = OFFICIAL_GUIDES.map((g) => g.slug)
    expect(new Set(slugs).size).toBe(slugs.length)
    for (const g of OFFICIAL_GUIDES) {
      expect(g.slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/)
      expect(Number.isNaN(Date.parse(g.publishedAt)), g.slug).toBe(false)
      expect(g.title.includes('\n'), g.slug).toBe(false)
      const media = guideMediaRow(g)
      for (const url of [media?.url, media?.posterUrl]) {
        if (url) expect(existsSync(PUBLIC_DIR + url), url).toBe(true)
      }
    }
  })

  it('publikuje poradnik z rolką w feedzie', async () => {
    await syncOfficialContent([guide()])
    const { agent } = await loggedInAgent()

    const res = await agent.get('/api/feed?filter=guides')

    expect(res.body.items).toHaveLength(1)
    expect(res.body.items[0]).toMatchObject({
      type: 'guide',
      content: 'Tytuł\nTreść',
      category: 'sport',
      createdAt: '2026-12-01T08:00:00.000Z',
      author: { alias: OFFICIAL_ALIAS, isOfficial: true },
      media: {
        kind: 'video',
        url: '/media/guides/test.mp4',
        posterUrl: '/media/guides/test.webp',
        alt: 'Opis',
        credit: 'wideo AI',
      },
    })
  })

  it('ponowna synchronizacja poprawia treść i zachowuje komentarze oraz wsparcie', async () => {
    await syncOfficialContent([guide()])
    const { agent } = await loggedInAgent()
    const post = await prisma.post.findFirstOrThrow({ where: { slug: 'test' } })
    await agent.post(`/api/posts/${post.id}/support`).expect(200)
    await agent.post(`/api/posts/${post.id}/comments`).send({ content: 'Działa' }).expect(201)

    await syncOfficialContent([guide({ body: 'Poprawka', media: undefined })])

    const res = await agent.get(`/api/posts/${post.id}`)
    expect(res.body).toMatchObject({
      content: 'Tytuł\nPoprawka',
      media: null,
      supportCount: 1,
      commentCount: 1,
    })
    expect(await prisma.post.count({ where: { type: 'guide' } })).toBe(1)
  })

  it('pomija poradnik z przyszłą datą', async () => {
    const count = await syncOfficialContent([guide()], new Date('2026-11-30T00:00:00Z'))
    expect(count).toBe(0)
    expect(await prisma.post.count()).toBe(0)
  })

  it('przejmuje stare konto zespołu razem z wpisami', async () => {
    const old = await prisma.user.create({
      data: {
        alias: 'ZespolSecretGoals',
        role: 'team',
        posts: { create: { type: 'guide', content: 'Stary' } },
      },
    })
    await syncOfficialContent([])
    const users = await prisma.user.findMany({ include: { posts: true } })
    expect(users).toHaveLength(1)
    expect(users[0]).toMatchObject({ id: old.id, alias: OFFICIAL_ALIAS })
    expect(users[0]?.posts).toHaveLength(1)
  })

  it('nie publikuje z konta zwykłego użytkownika o tej nazwie', async () => {
    await prisma.user.create({ data: { alias: OFFICIAL_ALIAS } })
    await expect(syncOfficialContent([guide()])).rejects.toThrow('zwykłego konta')
  })

  it('na oficjalne konto nie da się zalogować', async () => {
    await syncOfficialContent([])
    const account = await prisma.user.findUniqueOrThrow({
      where: { alias: OFFICIAL_ALIAS },
      include: { authAccounts: true },
    })
    expect(account).toMatchObject({ email: null, passwordHash: null, authAccounts: [] })
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: OFFICIAL_ALIAS, password: 'haslo1234' })
    expect(res.status).toBeGreaterThanOrEqual(400)
  })
})
