import type { Prisma } from '../generated/prisma/client.js'
import { dateToDay, type Day } from '../domain/days.js'
import { FEED_PAGE, parseFeedFilter, parsePageQuery, type FeedFilter } from '../domain/feedRules.js'
import type { GoalCategory, GoalStatus, GoalType } from '../domain/goalRules.js'
import type { EntryKind, MilestoneKey } from '../domain/progressRules.js'
import prisma from '../prisma.js'
import { HttpError } from '../utils/httpError.js'
import { attachStats, goalSelect, type GoalDto } from './goalsService.js'

/**
 * Wpis widoczny w Społeczności (ADR-023): poradnik zespołu albo post publicznego celu, który nie
 * jest zarchiwizowany. Ten sam warunek pilnuje feedu, wsparcia i komentarzy.
 */
export const visiblePostWhere = {
  OR: [{ type: 'guide', goalId: null }, { goal: { isPublic: true, status: { not: 'archived' } } }],
} satisfies Prisma.PostWhereInput

/**
 * Kamienie milowe autora, który wyłączył je w ustawieniach profilu, widzi tylko on sam (ADR-025).
 * Warunek dotyczy list w feedzie; wpis otwarty bezpośrednio po id działa bez zmian.
 */
export function respectsMilestoneSetting(userId: string): Prisma.PostWhereInput {
  return {
    OR: [
      { type: { not: 'milestone' } },
      { authorId: userId },
      { author: { showMilestones: true } },
    ],
  }
}

export type PostType = 'goal' | 'progress' | 'milestone' | 'guide'

/** Statystyki celu, które widzą inni (bez dni do uzupełnienia itp.) */
export interface PublicGoalStats {
  currentStreak: number | null
  longestStreak: number | null
  total: number | null
  percent: number | null
  thisWeekCount: number | null
}

/** Zdjęcie albo rolka poradnika (ADR-027) */
export interface PostMediaDto {
  kind: 'image' | 'video'
  url: string
  posterUrl: string | null
  alt: string
  credit: string | null
}

/** Wpis w feedzie i w GET /api/posts/:id. Bez e-maila i id autora (ADR-007). */
export interface PostDto {
  id: string
  type: PostType
  milestone: MilestoneKey | null
  content: string | null
  createdAt: Date
  /** isOfficial = konto Secret Goals (ADR-027) */
  author: { alias: string; isOfficial: boolean }
  isMine: boolean
  goal: {
    id: string
    title: string
    category: GoalCategory | null
    type: GoalType
    targetValue: number | null
    status: GoalStatus
    stats: PublicGoalStats
  } | null
  entry: { day: Day; kind: EntryKind; value: number } | null
  /** Kategoria poradnika; kategoria celu jest w goal.category */
  category: GoalCategory | null
  media: PostMediaDto | null
  supportCount: number
  commentCount: number
  supportedByMe: boolean
}

function postSelect(userId: string) {
  return {
    id: true,
    type: true,
    milestone: true,
    content: true,
    createdAt: true,
    authorId: true,
    author: { select: { alias: true, role: true } },
    category: true,
    media: { select: { kind: true, url: true, posterUrl: true, alt: true, credit: true } },
    goal: { select: goalSelect },
    progressEntry: { select: { day: true, kind: true, value: true } },
    supports: { where: { userId }, select: { userId: true } },
    _count: { select: { supports: true, comments: true } },
  } satisfies Prisma.PostSelect
}

type PostRow = Prisma.PostGetPayload<{ select: ReturnType<typeof postSelect> }>

/** Zamienia wiersze na DTO; statystyki celów liczone raz dla całej strony */
async function toDtos(userId: string, rows: PostRow[]): Promise<PostDto[]> {
  const goals = [...new Map(rows.flatMap((r) => (r.goal ? [[r.goal.id, r.goal]] : []))).values()]
  const withStats = new Map<string, GoalDto>(
    (await attachStats(goals)).map((g) => [g.id, g] as const)
  )

  return rows.map((row) => {
    const goal = row.goal ? withStats.get(row.goal.id) : undefined
    return {
      id: row.id,
      type: row.type as PostType,
      milestone: row.milestone as MilestoneKey | null,
      content: row.content,
      createdAt: row.createdAt,
      author: { alias: row.author.alias, isOfficial: row.author.role === 'team' },
      isMine: row.authorId === userId,
      goal: goal
        ? {
            id: goal.id,
            title: goal.title,
            category: goal.category as GoalCategory | null,
            type: goal.type as GoalType,
            targetValue: goal.targetValue,
            status: goal.status as GoalStatus,
            stats: {
              currentStreak: goal.stats.currentStreak,
              longestStreak: goal.stats.longestStreak,
              total: goal.stats.total,
              percent: goal.stats.percent,
              thisWeekCount: goal.stats.thisWeekCount,
            },
          }
        : null,
      entry: row.progressEntry
        ? {
            day: dateToDay(row.progressEntry.day),
            kind: row.progressEntry.kind as EntryKind,
            value: row.progressEntry.value,
          }
        : null,
      category: row.category as GoalCategory | null,
      media: row.media ? { ...row.media, kind: row.media.kind as PostMediaDto['kind'] } : null,
      supportCount: row._count.supports,
      commentCount: row._count.comments,
      supportedByMe: row.supports.length > 0,
    }
  })
}

/** Warunek filtra; null = filtr z góry pusty (np. „Podobne cele” bez aktywnych celów) */
async function filterWhere(
  userId: string,
  filter: FeedFilter
): Promise<Prisma.PostWhereInput | null> {
  switch (filter) {
    case 'all':
      return {}
    case 'milestones':
      return { type: 'milestone' }
    case 'guides':
      return { type: 'guide' }
    case 'similar': {
      const own = await prisma.goal.findMany({
        where: { userId, status: 'active', category: { not: null } },
        select: { category: true },
        distinct: ['category'],
      })
      const categories = own.flatMap((g) => (g.category ? [g.category] : []))
      if (categories.length === 0) return null
      return {
        authorId: { not: userId },
        author: { hideInSimilar: false },
        goal: { category: { in: categories } },
      }
    }
  }
}

/** GET /api/feed: wpisy od najnowszych, stronicowane kursorem (US04, ADR-006) */
export async function getFeed(
  userId: string,
  query: Record<string, unknown>
): Promise<{ items: PostDto[]; nextCursor: string | null }> {
  const filter = parseFeedFilter(query.filter)
  const { limit, cursor } = parsePageQuery(query, FEED_PAGE)

  const extra = await filterWhere(userId, filter)
  if (extra === null) {
    if (cursor) throw new HttpError(400, 'Nieprawidłowy kursor')
    return { items: [], nextCursor: null }
  }
  const where: Prisma.PostWhereInput = {
    AND: [visiblePostWhere, respectsMilestoneSetting(userId), extra],
  }

  if (cursor) {
    const exists = await prisma.post.count({ where: { AND: [where, { id: cursor }] } })
    if (exists === 0) throw new HttpError(400, 'Nieprawidłowy kursor')
  }

  const rows = await prisma.post.findMany({
    where,
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: limit + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    select: postSelect(userId),
  })
  const page = rows.slice(0, limit)
  return {
    items: await toDtos(userId, page),
    nextCursor: rows.length > limit ? (page.at(-1)?.id ?? null) : null,
  }
}

/** GET /api/posts/:id: jeden widoczny wpis, np. nagłówek panelu komentarzy */
export async function getPost(userId: string, postId: string): Promise<PostDto> {
  const row = await prisma.post.findFirst({
    where: { AND: [visiblePostWhere, { id: postId }] },
    select: postSelect(userId),
  })
  if (!row) throw new HttpError(404, 'Nie znaleziono wpisu')
  const [dto] = await toDtos(userId, [row])
  return dto!
}

/** Widoczny wpis do wsparcia i komentarzy; niewidoczny lub nieistniejący daje 404 */
export async function findVisiblePost(postId: string): Promise<{ id: string; authorId: string }> {
  const post = await prisma.post.findFirst({
    where: { AND: [visiblePostWhere, { id: postId }] },
    select: { id: true, authorId: true },
  })
  if (!post) throw new HttpError(404, 'Nie znaleziono wpisu')
  return post
}
