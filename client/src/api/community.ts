import { apiRequest } from './client'
import type { GoalCategory, GoalStatus, GoalType, MilestoneKey } from './goals'
import type { EntryKind } from './progress'

export type FeedFilter = 'all' | 'similar' | 'milestones' | 'guides'
export type PostType = 'goal' | 'progress' | 'milestone' | 'guide'

/** Publiczny wycinek statystyk celu w feedzie (ADR-023). */
export interface PublicGoalStats {
  currentStreak: number | null
  longestStreak: number | null
  total: number | null
  percent: number | null
  thisWeekCount: number | null
}

/** Zdjęcie albo rolka poradnika (ADR-027). */
export interface PostMedia {
  kind: 'image' | 'video'
  url: string
  posterUrl: string | null
  alt: string
  /** Pochodzenie materiału, np. „obraz AI”. */
  credit: string | null
}

/** Wpis w feedzie Społeczności (GET /api/feed oraz GET /api/posts/:id). Bez e-maila i id autora (ADR-007). */
export interface FeedPost {
  id: string
  type: PostType
  milestone: MilestoneKey | null
  content: string | null
  createdAt: string
  /** isOfficial: konto Secret Goals (ADR-027). */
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
  entry: {
    day: string
    kind: EntryKind
    value: number
  } | null
  /** Kategoria poradnika; kategoria celu jest w goal.category. */
  category: GoalCategory | null
  media: PostMedia | null
  supportCount: number
  commentCount: number
  supportedByMe: boolean
}

/** Komentarz pod wpisem (GET/POST /api/posts/:id/comments). Bez e-maila i id autora (ADR-007). */
export interface PostComment {
  id: string
  content: string
  createdAt: string
  author: { alias: string }
  isMine: boolean
  /** true dla autora komentarza oraz autora wpisu (ADR-023). */
  canDelete: boolean
}

export interface SupportState {
  supportCount: number
  supportedByMe: boolean
}

export interface CursorPage<T> {
  items: T[]
  nextCursor: string | null
}

export interface FeedQueryOptions {
  filter?: FeedFilter
  limit?: number
  cursor?: string | null
  signal?: AbortSignal
}

export interface CommentsQueryOptions {
  limit?: number
  cursor?: string | null
  signal?: AbortSignal
}

export const FEED_DEFAULT_LIMIT = 20
export const COMMENTS_DEFAULT_LIMIT = 50
export const COMMENT_MAX_LENGTH = 500

/**
 * GET /api/feed: pobiera stronę wpisów Społeczności od najnowszych (US04, ADR-023).
 */
export function apiGetFeed(options: FeedQueryOptions = {}): Promise<CursorPage<FeedPost>> {
  const params = new URLSearchParams()
  if (options.filter) params.set('filter', options.filter)
  if (options.limit !== undefined) params.set('limit', String(options.limit))
  if (options.cursor) params.set('cursor', options.cursor)
  const query = params.toString()
  const path = query ? `/api/feed?${query}` : '/api/feed'

  return apiRequest<CursorPage<FeedPost>>(path, {
    method: 'GET',
    signal: options.signal,
  })
}

/**
 * GET /api/posts/:id: pobiera jeden widoczny wpis.
 */
export function apiGetPost(postId: string, signal?: AbortSignal): Promise<FeedPost> {
  return apiRequest<FeedPost>(`/api/posts/${encodeURIComponent(postId)}`, {
    method: 'GET',
    signal,
  })
}

/**
 * POST /api/posts/:id/support: dodaje wsparcie („Wspieram”). Idempotentne (ADR-023).
 */
export function apiAddSupport(postId: string): Promise<SupportState> {
  return apiRequest<SupportState>(`/api/posts/${encodeURIComponent(postId)}/support`, {
    method: 'POST',
  })
}

/**
 * DELETE /api/posts/:id/support: cofa wsparcie („Wspieram”). Idempotentne (ADR-023).
 */
export function apiRemoveSupport(postId: string): Promise<SupportState> {
  return apiRequest<SupportState>(`/api/posts/${encodeURIComponent(postId)}/support`, {
    method: 'DELETE',
  })
}

/**
 * GET /api/posts/:id/comments: pobiera stronę komentarzy od najstarszych (US04).
 */
export function apiGetComments(
  postId: string,
  options: CommentsQueryOptions = {}
): Promise<CursorPage<PostComment>> {
  const params = new URLSearchParams()
  if (options.limit !== undefined) params.set('limit', String(options.limit))
  if (options.cursor) params.set('cursor', options.cursor)
  const query = params.toString()
  const path = query
    ? `/api/posts/${encodeURIComponent(postId)}/comments?${query}`
    : `/api/posts/${encodeURIComponent(postId)}/comments`

  return apiRequest<CursorPage<PostComment>>(path, {
    method: 'GET',
    signal: options.signal,
  })
}

/**
 * POST /api/posts/:id/comments: publikuje komentarz pod wpisem (US04 sc. 1 i 2).
 */
export function apiAddComment(postId: string, content: string): Promise<PostComment> {
  return apiRequest<PostComment>(`/api/posts/${encodeURIComponent(postId)}/comments`, {
    method: 'POST',
    body: { content },
  })
}

/**
 * DELETE /api/posts/:id/comments/:commentId: usuwa komentarz (autor komentarza lub autor wpisu).
 */
export function apiDeleteComment(postId: string, commentId: string): Promise<void> {
  return apiRequest<void>(
    `/api/posts/${encodeURIComponent(postId)}/comments/${encodeURIComponent(commentId)}`,
    {
      method: 'DELETE',
    }
  )
}
