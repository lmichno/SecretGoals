import * as fc from 'fast-check'
import type { Router } from 'express'
import authRoutes from '../src/routes/auth.js'
import feedRoutes from '../src/routes/feed.js'
import goalsRoutes from '../src/routes/goals.js'
import healthRoutes from '../src/routes/health.js'
import postsRoutes from '../src/routes/posts.js'
import profileRoutes from '../src/routes/profile.js'
import type { BodyFields } from './arbitraries.js'
import { OWNER_EMAIL, PASSWORD, type Fixtures } from './fixtures.js'

/** Routery z app.ts. Test „lista routerów jest pełna” pilnuje, żeby żadnego nie brakowało. */
export const ROUTERS: Record<string, Router> = {
  '/api/health': healthRoutes,
  '/api/auth': authRoutes,
  '/api/goals': goalsRoutes,
  '/api/posts': postsRoutes,
  '/api/feed': feedRoutes,
  '/api/profile': profileRoutes,
}

export interface Endpoint {
  /** Np. "POST /api/goals/:id/progress" */
  name: string
  method: string
  path: string
  needsAuth: boolean
  hints: Hints
}

/** Podpowiedzi, dzięki którym część żądań jest poprawna i dochodzi do logiki i bazy */
interface Hints {
  body?: BodyFields
  /** Parametry query, które endpoint czyta */
  query?: string[]
  /** Poprawne wartości parametrów ścieżki */
  params?: (f: Fixtures) => Record<string, string>
  /** Liczy bcrypt, więc dostaje mniej żądań */
  slow?: boolean
}

const optional = (arb: fc.Arbitrary<unknown>) => fc.option(arb, { nil: undefined })
const text = fc.string({ unit: 'grapheme', minLength: 1, maxLength: 60 })
const today = () => new Date().toISOString().slice(0, 10)
const alias = fc.integer({ min: 10, max: 99 }).map((n) => `CichyLis${n}`)

const goalId = (f: Fixtures) => ({ id: f.streakGoal })
const entryIds = (f: Fixtures) => ({ id: f.amountGoal, entryId: f.entry })
const otherPost = (f: Fixtures) => ({ id: f.otherPost, commentId: f.comment })

const HINTS: Record<string, Hints> = {
  'POST /api/auth/register': {
    slow: true,
    body: {
      email: fc.emailAddress(),
      password: fc.string({ unit: 'grapheme-ascii', minLength: 8, maxLength: 40 }),
      alias: optional(alias),
    },
  },
  'POST /api/auth/login': {
    slow: true,
    body: { email: fc.constant(OWNER_EMAIL), password: fc.constantFrom(PASSWORD, 'zle-haslo') },
  },
  'GET /api/auth/google': { query: ['alias'] },
  'GET /api/auth/google/callback': { query: ['code', 'state', 'error'] },
  'POST /api/goals': {
    body: {
      title: text,
      description: optional(text),
      category: fc.constantFrom('nalog', 'finanse', 'sport', 'inne'),
      type: fc.constantFrom('daily_streak', 'amount', 'weekly_count'),
      targetValue: fc.integer({ min: 1, max: 7 }),
      isPublic: fc.boolean(),
    },
  },
  'GET /api/goals/:id': { params: goalId },
  'PATCH /api/goals/:id': {
    params: goalId,
    body: {
      targetDate: optional(fc.constant(null)),
      status: fc.constantFrom('completed', 'archived'),
    },
  },
  'DELETE /api/goals/:id': { params: goalId },
  'GET /api/goals/:id/progress': { params: entryIds, query: ['cursor'] },
  'POST /api/goals/:id/progress': {
    params: entryIds,
    body: {
      amount: fc.integer({ min: 1, max: 2000 }),
      note: optional(text),
      shareNote: fc.boolean(),
      day: optional(fc.date({ min: new Date(), max: new Date() }).map(today)),
    },
  },
  'DELETE /api/goals/:id/progress/:entryId': { params: entryIds },
  'GET /api/posts/:id': { params: otherPost },
  'PATCH /api/posts/:id': { params: (f) => ({ id: f.ownPost }), body: { content: optional(text) } },
  'POST /api/posts/:id/support': { params: otherPost },
  'DELETE /api/posts/:id/support': { params: otherPost },
  'GET /api/posts/:id/comments': { params: otherPost, query: ['limit', 'cursor'] },
  'POST /api/posts/:id/comments': { params: otherPost, body: { content: text } },
  'DELETE /api/posts/:id/comments/:commentId': { params: otherPost },
  'GET /api/feed': { query: ['filter', 'limit', 'cursor'] },
  'PATCH /api/profile/alias': { body: { alias } },
  'PATCH /api/profile/settings': {
    body: { showMilestones: fc.boolean(), hideInSimilar: fc.boolean() },
  },
  'POST /api/profile/password': {
    slow: true,
    body: {
      currentPassword: fc.constant(PASSWORD),
      newPassword: fc.string({ unit: 'grapheme-ascii', minLength: 8, maxLength: 40 }),
    },
  },
}

/** Domyślne parametry trasy bez podpowiedzi, np. dodanej później */
function defaultParams(mount: string): (f: Fixtures) => Record<string, string> {
  return mount === '/api/posts' ? otherPost : goalId
}

function isPublic(name: string): boolean {
  return (
    name.startsWith('GET /api/health') ||
    (name.includes(' /api/auth/') && name !== 'GET /api/auth/me')
  )
}

/** Wszystkie trasy odczytane z routerów Expressa. Nowy endpoint sam wchodzi do fuzzingu. */
export function listEndpoints(): Endpoint[] {
  return Object.entries(ROUTERS).flatMap(([mount, router]) =>
    router.stack.flatMap(({ route }) => {
      if (!route) return []
      const path = `${mount}${route.path === '/' ? '' : route.path}`
      return [...new Set(route.stack.map((layer) => layer.method.toUpperCase()))].map((method) => {
        const name = `${method} ${path}`
        return {
          name,
          method,
          path,
          needsAuth: !isPublic(name),
          hints: { params: defaultParams(mount), ...HINTS[name] },
        }
      })
    })
  )
}

/** Endpointy, w których część żądań fuzzera musi się udać (inaczej nie dochodzimy do bazy) */
export const hasHints = (endpoint: Endpoint) => endpoint.name in HINTS
