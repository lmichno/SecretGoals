/**
 * Scenariusz 2: GET /api/goals zalogowanego użytkownika (odczyt listy celów + liczenie statystyk).
 * Plan testów: 20 VU przez 1 min, kryteria: p95 < 200 ms, błędy < 1%.
 */
import { check } from 'k6'
import http from 'k6/http'
import { authParams, BASE_URL, IS_SMOKE, loginAndGetCookie, manifest } from './common.js'

const VUS = IS_SMOKE ? 5 : 20

export const options = {
  vus: VUS,
  duration: IS_SMOKE ? '10s' : '60s',
  setupTimeout: '60s',
  thresholds: {
    'http_req_duration{phase:measure}': ['p(95)<200'],
    http_req_failed: ['rate<0.01'],
    checks: ['rate>0.99'],
  },
}

export function setup() {
  const cookies = manifest.poolUsers.slice(0, VUS).map((email) => loginAndGetCookie(email))
  return { cookies }
}

export default function (data) {
  const cookie = data.cookies[(__VU - 1) % data.cookies.length]
  const res = http.get(`${BASE_URL}/api/goals`, authParams(cookie, { endpoint: 'goals_list' }))
  check(res, {
    'goals list status 200': (r) => r.status === 200,
    'goals list non-empty array': (r) => {
      const body = r.json()
      return Array.isArray(body) && body.length > 0 && body[0].stats !== undefined
    },
  })
}
