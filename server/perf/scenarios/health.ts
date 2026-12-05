/**
 * Scenariusz 1: GET /api/health (punkt odniesienia / baseline).
 * Plan testów: 50 VU przez 1 min, kryteria: p95 < 50 ms, błędy < 1%.
 */
import { check } from 'k6'
import http from 'k6/http'
import type { Options } from 'k6/options'
import { BASE_URL, IS_SMOKE } from './common.ts'

export const options: Options = {
  vus: IS_SMOKE ? 10 : 50,
  duration: IS_SMOKE ? '10s' : '60s',
  thresholds: {
    'http_req_duration{phase:measure}': ['p(95)<50'],
    http_req_failed: ['rate<0.01'],
    checks: ['rate>0.99'],
  },
}

export default function () {
  const res = http.get(`${BASE_URL}/api/health`, {
    tags: { phase: 'measure', endpoint: 'health' },
  })
  check(res, {
    'health status 200': (r) => r.status === 200,
    'health body ok': (r) => r.json('status') === 'ok',
  })
}
