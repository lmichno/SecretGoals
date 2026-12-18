// Reguły Społeczności (US04, ADR-023): filtry feedu i stronicowanie kursorem (ADR-006).
import { HttpError } from '../utils/httpError.js'

/** all = „Dla Ciebie”, similar = „Podobne cele”, milestones = „Kamienie milowe”, guides = „Poradniki” */
export const FEED_FILTERS = ['all', 'similar', 'milestones', 'guides'] as const
export type FeedFilter = (typeof FEED_FILTERS)[number]

export const FEED_PAGE = { defaultLimit: 20, maxLimit: 50 }
export const COMMENTS_PAGE = { defaultLimit: 50, maxLimit: 50 }

export interface PageQuery {
  limit: number
  /** Id ostatniego elementu poprzedniej strony */
  cursor: string | null
}

/** Czyta `limit` i `cursor` z query. Zły limit daje 400. */
export function parsePageQuery(
  query: Record<string, unknown>,
  opts: { defaultLimit: number; maxLimit: number }
): PageQuery {
  let limit = opts.defaultLimit
  if (query.limit !== undefined) {
    const raw = query.limit
    const n = typeof raw === 'string' && /^\d+$/.test(raw) ? Number(raw) : NaN
    if (!Number.isInteger(n) || n < 1 || n > opts.maxLimit) {
      throw new HttpError(400, `Limit musi być liczbą od 1 do ${opts.maxLimit}`)
    }
    limit = n
  }
  const cursor = typeof query.cursor === 'string' && query.cursor !== '' ? query.cursor : null
  return { limit, cursor }
}

export function parseFeedFilter(value: unknown): FeedFilter {
  if (value === undefined) return 'all'
  if (typeof value === 'string' && (FEED_FILTERS as readonly string[]).includes(value)) {
    return value as FeedFilter
  }
  throw new HttpError(400, 'Nieznany filtr feedu')
}
