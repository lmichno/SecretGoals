/**
 * Scenariusz 3: POST /api/goals + GET /api/goals (+ sprzątanie DELETE /api/goals/:id).
 * Każde VU korzysta z dedykowanego konta (0 aktywnych celów na start), żeby nie trafiać
 * w biznesowy limit MAX_ACTIVE_GOALS = 5.
 * Plan testów: 10 VU przez 1 min, kryteria: p95 < 300 ms, błędy < 1%.
 */
import { check } from 'k6'
import http from 'k6/http'
import type { Options } from 'k6/options'
import { authParams, BASE_URL, IS_SMOKE, loginAndGetCookie, manifest } from './common.ts'

const VUS = IS_SMOKE ? 3 : 10

interface SetupData {
  cookies: string[]
}

export const options: Options = {
  vus: VUS,
  duration: IS_SMOKE ? '10s' : '60s',
  setupTimeout: '60s',
  thresholds: {
    'http_req_duration{phase:measure}': ['p(95)<300'],
    'http_req_duration{endpoint:goals_create}': ['p(95)<300'],
    'http_req_duration{endpoint:goals_list}': ['p(95)<300'],
    http_req_failed: ['rate<0.01'],
    checks: ['rate>0.99'],
  },
}

export function setup(): SetupData {
  const cookies = manifest.writerUsers.slice(0, VUS).map((email) => loginAndGetCookie(email))
  return { cookies }
}

export default function (data: SetupData) {
  const cookie = data.cookies[(__VU - 1) % data.cookies.length]!
  const payload = JSON.stringify({
    title: `Cel perf VU${__VU}-${__ITER}`,
    description: 'Cel utworzony w scenariuszu obciążeniowym zapisu.',
    type: 'daily_streak',
    category: 'zdrowie',
    isPublic: true,
  })

  const createRes = http.post(
    `${BASE_URL}/api/goals`,
    payload,
    authParams(cookie, { endpoint: 'goals_create' })
  )
  const createdOk = check(createRes, {
    'create goal status 201': (r) => r.status === 201,
    'create goal returns id': (r) => typeof r.json('id') === 'string',
  })

  const listRes = http.get(`${BASE_URL}/api/goals`, authParams(cookie, { endpoint: 'goals_list' }))
  check(listRes, {
    'list goals after create 200': (r) => r.status === 200,
  })

  if (createdOk) {
    const goalId = String(createRes.json('id'))
    const delRes = http.del(
      `${BASE_URL}/api/goals/${goalId}`,
      null,
      authParams(cookie, { endpoint: 'goals_delete' })
    )
    check(delRes, {
      'cleanup goal status 204': (r) => r.status === 204,
    })
  }
}
