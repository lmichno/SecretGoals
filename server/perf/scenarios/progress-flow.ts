/**
 * Scenariusz 5: US03 — pełny przepływ postępu celu:
 * POST /api/goals/:id/progress (transakcja + notatka + kamienie milowe + statystyki)
 * → GET /api/goals/:id/progress (stronicowanie kursorem: strona 1 i 2)
 * → DELETE /api/goals/:id/progress/:entryId (cofnięcie i sprzątanie).
 * Obciążenie: 10 VU przez 1 min, kryteria: p95 zapisu/usunięcia < 300 ms, odczytu < 200 ms, błędy < 1%.
 */
import { check } from 'k6'
import http from 'k6/http'
import type { Options } from 'k6/options'
import { authParams, BASE_URL, IS_SMOKE, loginAndGetCookie, manifest } from './common.ts'

const VUS = IS_SMOKE ? 3 : 10

interface ProgressAccount {
  goalId: string
  cookie: string
}

interface SetupData {
  accounts: ProgressAccount[]
}

export const options: Options = {
  vus: VUS,
  duration: IS_SMOKE ? '10s' : '60s',
  setupTimeout: '60s',
  thresholds: {
    'http_req_duration{phase:measure}': ['p(95)<300'],
    'http_req_duration{endpoint:progress_add}': ['p(95)<300'],
    'http_req_duration{endpoint:progress_list}': ['p(95)<200'],
    'http_req_duration{endpoint:progress_delete}': ['p(95)<300'],
    http_req_failed: ['rate<0.01'],
    checks: ['rate>0.99'],
  },
}

export function setup(): SetupData {
  const accounts = manifest.progressUsers.slice(0, VUS).map((item) => ({
    goalId: item.goalId,
    cookie: loginAndGetCookie(item.email),
  }))
  return { accounts }
}

export default function (data: SetupData) {
  const { goalId, cookie } = data.accounts[(__VU - 1) % data.accounts.length]!

  const addRes = http.post(
    `${BASE_URL}/api/goals/${goalId}/progress`,
    JSON.stringify({
      kind: 'deposit',
      amount: 10,
      note: `Wpłata testowa VU${__VU} iteracja ${__ITER}`,
      shareNote: true,
    }),
    authParams(cookie, { endpoint: 'progress_add' })
  )

  const addedOk = check(addRes, {
    'add progress status 201': (r) => r.status === 201,
    'add progress returns entry id': (r) => typeof r.json('entry.id') === 'string',
  })

  const page1Res = http.get(
    `${BASE_URL}/api/goals/${goalId}/progress`,
    authParams(cookie, { endpoint: 'progress_list' })
  )
  check(page1Res, {
    'list progress page 1 status 200': (r) => r.status === 200,
    'list progress returns 30 items': (r) => {
      const items = r.json('items')
      return Array.isArray(items) && items.length === 30
    },
  })

  const nextCursor = page1Res.status === 200 ? page1Res.json('nextCursor') : null
  if (typeof nextCursor === 'string' && nextCursor.length > 0) {
    const page2Res = http.get(
      `${BASE_URL}/api/goals/${goalId}/progress?cursor=${encodeURIComponent(nextCursor)}`,
      authParams(cookie, { endpoint: 'progress_list' })
    )
    check(page2Res, {
      'list progress page 2 status 200': (r) => r.status === 200,
    })
  }

  if (addedOk) {
    const entryId = String(addRes.json('entry.id'))
    const delRes = http.del(
      `${BASE_URL}/api/goals/${goalId}/progress/${entryId}`,
      null,
      authParams(cookie, { endpoint: 'progress_delete' })
    )
    check(delRes, {
      'delete progress status 200': (r) => r.status === 200,
    })
  }
}
