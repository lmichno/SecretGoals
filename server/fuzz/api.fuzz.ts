import * as fc from 'fast-check'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { app } from '../src/app.js'
import { OAUTH_COOKIE_NAME } from '../src/controllers/googleAuthController.js'
import prisma from '../src/prisma.js'
import { bodyFor, encodedTrickyPart, trickyString, wireBody } from './arbitraries.js'
import { hasHints, listEndpoints, ROUTERS, type Endpoint } from './endpoints.js'
import { ownerCookie, resetFixtures, type Fixtures } from './fixtures.js'
import { findViolation } from './oracle.js'
import { FuzzReport } from './report.js'
import { FUZZ_RUNS, FUZZ_SEED, FUZZ_SLOW_RUNS } from './settings.js'
import { startTarget, type FuzzRequest, type FuzzResponse, type Target } from './target.js'

const GOOGLE_CLIENT_ID = 'fuzz-client'
const OAUTH_STATE = 'fuzz-state'

/** Odpowiedź Google na wymianę kodu: poprawny token, ale z danymi użytkownika z parametru code */
function fakeGoogleResponse(code: string): Response {
  const claims = {
    iss: 'https://accounts.google.com',
    aud: GOOGLE_CLIENT_ID,
    exp: Math.floor(Date.now() / 1000) + 3600,
    sub: code,
    email: code,
    email_verified: true,
  }
  const payload = Buffer.from(JSON.stringify(claims)).toString('base64url')
  return Response.json({ id_token: `x.${payload}.x` })
}

const oauthCookie = `${OAUTH_COOKIE_NAME}=${Buffer.from(
  JSON.stringify({ state: OAUTH_STATE, codeVerifier: 'x' })
).toString('base64url')}`

type Session = 'valid' | 'none' | 'broken'

interface Case {
  /** Zamienniki parametrów ścieżki; brak = poprawna wartość */
  params: Record<string, string>
  query: string
  session: Session
  brokenCookie: string
  body: { text: string; headers: Record<string, string> } | null
}

/** Losowe żądania do jednego endpointu: większość z poprawną sesją i identyfikatorem */
function casesFor(endpoint: Endpoint): fc.Arbitrary<Case> {
  const paramNames = [...endpoint.path.matchAll(/:(\w+)/g)].map((m) => m[1]!)
  const params =
    paramNames.length === 0
      ? fc.constant({})
      : fc.oneof(
          { weight: 3, arbitrary: fc.constant({}) },
          {
            weight: 1,
            arbitrary: fc.dictionary(fc.constantFrom(...paramNames), encodedTrickyPart, {
              minKeys: 1,
              maxKeys: paramNames.length,
            }),
          }
        )

  const queryValue = fc.oneof(
    encodedTrickyPart,
    fc.constantFrom('1', '50', '51', '0', '-1', 'all', 'similar', 'guides', OAUTH_STATE)
  )
  const queryPair = fc
    .tuple(fc.constantFrom(...(endpoint.hints.query ?? ['x'])), queryValue)
    .map(([name, value]) => `${name}=${value}`)
  const query = fc.oneof(
    { weight: endpoint.hints.query ? 1 : 9, arbitrary: fc.constant('') },
    {
      weight: 2,
      arbitrary: fc
        .array(queryPair, { minLength: 1, maxLength: 3 })
        .map((pairs) => `?${pairs.join('&')}`),
    }
  )

  const hasBody = endpoint.method !== 'GET' && endpoint.method !== 'DELETE'
  return fc.record({
    params,
    query,
    session: fc.oneof(
      { weight: 10, arbitrary: fc.constant<Session>('valid') },
      { weight: 1, arbitrary: fc.constantFrom<Session>('none', 'broken') }
    ),
    brokenCookie: fc.oneof(
      fc.constantFrom('%', 'j:{"a":1}', 's:x', 'a.b.c', 'eyJhbGciOiJub25lIn0.eyJzdWIiOiJ4In0.'),
      trickyString.map((s) => encodeURIComponent(s.toWellFormed()).slice(0, 2000))
    ),
    body: hasBody ? wireBody(bodyFor(endpoint.hints.body ?? {})) : fc.constant(null),
  })
}

function toRequest(endpoint: Endpoint, testCase: Case, fixtures: Fixtures): FuzzRequest {
  const valid = endpoint.hints.params?.(fixtures) ?? {}
  const path = endpoint.path.replace(
    /:(\w+)/g,
    (_, name: string) => testCase.params[name] ?? valid[name] ?? 'x'
  )
  const cookies: string[] = []
  if (testCase.session === 'valid') cookies.push(ownerCookie())
  if (testCase.session === 'broken') cookies.push(`sg_token=${testCase.brokenCookie}`)
  if (endpoint.path.startsWith('/api/auth/google')) cookies.push(oauthCookie)
  return {
    method: endpoint.method,
    path: path + testCase.query,
    headers: {
      ...testCase.body?.headers,
      ...(cookies.length > 0 ? { cookie: cookies.join('; ') } : {}),
    },
    ...(testCase.body ? { body: testCase.body.text } : {}),
  }
}

/** Opis żądania do raportu, bez ciasteczka sesji */
function describeRequest(request: FuzzRequest): string {
  const { cookie: _cookie, ...headers } = request.headers
  return `${request.method} ${request.path} ${JSON.stringify(headers)} ${JSON.stringify(request.body ?? '')}`
}

const report = new FuzzReport()
let target: Target
let fixtures: Fixtures

beforeAll(async () => {
  target = await startTarget()
  vi.stubEnv('GOOGLE_CLIENT_ID', GOOGLE_CLIENT_ID)
  vi.stubEnv('GOOGLE_CLIENT_SECRET', 'fuzz-secret')
  vi.stubGlobal('fetch', async (_url: string, init: { body: URLSearchParams }) =>
    fakeGoogleResponse(init.body.get('code') ?? '')
  )
})

beforeEach(async () => {
  fixtures = await resetFixtures()
})

afterAll(async () => {
  report.save()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  await target.close()
  await prisma.user.deleteMany()
  await prisma.$disconnect()
})

/** Wysyła żądanie, ocenia odpowiedź i przywraca stan bazy po udanym zapisie */
async function check(endpoint: Endpoint, testCase: Case) {
  const request = toRequest(endpoint, testCase, fixtures)
  let res: FuzzResponse | null = null
  let violation: string | null
  try {
    res = await target.send(request)
    violation = findViolation(endpoint, { validSession: testCase.session === 'valid' }, res)
  } catch (error) {
    violation = `brak odpowiedzi: ${error instanceof Error ? error.message : String(error)}`
  }
  if (res && res.status < 400 && endpoint.method !== 'GET') await resetFixtures()
  return { status: res?.status ?? null, violation, request }
}

describe(`fuzzing API (FUZZ_SEED=${FUZZ_SEED})`, () => {
  it('lista routerów jest pełna', () => {
    const mounted = app.router.stack.filter((layer) => 'stack' in layer.handle)

    expect(mounted.map((layer) => layer.handle)).toEqual(Object.values(ROUTERS))
  })

  it.each(listEndpoints().map((endpoint) => [endpoint.name, endpoint] as const))(
    '%s',
    async (name, endpoint) => {
      const numRuns = endpoint.hints.slow ? FUZZ_SLOW_RUNS : FUZZ_RUNS

      // Zbieramy wszystkie problemy, a nie tylko pierwszy, żeby raport pokazywał pełny obraz
      for (const testCase of await fc.sample(casesFor(endpoint), { seed: FUZZ_SEED, numRuns })) {
        const { status, violation, request } = await check(endpoint, testCase)
        report.record(name, status, violation, describeRequest(request))
      }

      expect(report.findingsFor(name)).toEqual([])
      if (hasHints(endpoint) && !name.includes('/google')) {
        expect(report.successes(name), 'żadne żądanie nie przeszło walidacji').toBeGreaterThan(0)
      }
    }
  )

  it('po fuzzingu serwer nadal działa', async () => {
    const res = await target.send({ method: 'GET', path: '/api/health', headers: {} })

    expect(res.status).toBe(200)
  })
})
