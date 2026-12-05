import { apiRequest } from './client'
import type { Goal, MilestoneKey } from './goals'

export type EntryKind = 'done' | 'slip' | 'deposit' | 'session'

export const NOTE_MAX_LENGTH = 500
export const AMOUNT_MAX = 10_000_000

export interface ProgressEntry {
  id: string
  day: string
  kind: EntryKind
  value: number
  note: string | null
  isShared: boolean
  createdAt: string
}

export interface ProgressEvent {
  kind: 'milestone' | 'completed'
  key: MilestoneKey
  postId: string | null
}

export interface AddProgressInput {
  kind?: EntryKind
  amount?: number
  day?: string
  note?: string | null
  shareNote?: boolean
}

export interface AddProgressResponse {
  entry: ProgressEntry
  goal: Goal
  events: ProgressEvent[]
}

export interface DeleteProgressResponse {
  goal: Goal
}

export interface ProgressHistoryResponse {
  items: ProgressEntry[]
  nextCursor: string | null
}

export interface MilestonePostResponse {
  id: string
  milestone: MilestoneKey
  content: string | null
}

/**
 * POST /api/goals/:id/progress: zapisuje wpis postępu aktywnego celu (US03)
 */
export function apiAddProgress(
  goalId: string,
  input: AddProgressInput = {}
): Promise<AddProgressResponse> {
  return apiRequest<AddProgressResponse>(`/api/goals/${encodeURIComponent(goalId)}/progress`, {
    method: 'POST',
    body: input,
  })
}

/**
 * DELETE /api/goals/:id/progress/:entryId: usuwa wpis postępu („Cofnij”, „−”, historia)
 */
export function apiDeleteProgress(
  goalId: string,
  entryId: string
): Promise<DeleteProgressResponse> {
  return apiRequest<DeleteProgressResponse>(
    `/api/goals/${encodeURIComponent(goalId)}/progress/${encodeURIComponent(entryId)}`,
    {
      method: 'DELETE',
    }
  )
}

/**
 * GET /api/goals/:id/progress: historia celu od najnowszych wpisów, po 30 na stronę
 */
export function apiGetProgressHistory(
  goalId: string,
  cursor?: string | null
): Promise<ProgressHistoryResponse> {
  const query = cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''
  return apiRequest<ProgressHistoryResponse>(
    `/api/goals/${encodeURIComponent(goalId)}/progress${query}`,
    {
      method: 'GET',
    }
  )
}

/**
 * PATCH /api/posts/:id: ustawia lub zmienia tekst „Pochwal się społeczności” na poście kamienia milowego
 */
export function apiUpdateMilestonePost(
  postId: string,
  content: string | null
): Promise<MilestonePostResponse> {
  return apiRequest<MilestonePostResponse>(`/api/posts/${encodeURIComponent(postId)}`, {
    method: 'PATCH',
    body: { content },
  })
}
