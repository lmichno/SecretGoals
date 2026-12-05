/**
 * Scenariusz 4: POST /api/auth/login (obciążenie CPU przez bcrypt cost 10, ADR-008).
 * Plan testów: 10 VU przez 1 min, kryteria: p95 < 500 ms, błędy < 1%.
 * Jeśli próg p95 nie przejdzie, opisujemy to jako świadomy kompromis bezpieczeństwa.
 */
import { check } from 'k6'
import http from 'k6/http'
import type { Options } from 'k6/options'
import { BASE_URL, IS_SMOKE, manifest } from './common.ts'

export const options: Options = {
  vus: IS_SMOKE ? 3 : 10,
  duration: IS_SMOKE ? '10s' : '60s',
  thresholds: {
    'http_req_duration{phase:measure}': ['p(95)<500'],
    http_req_failed: ['rate<0.01'],
    checks: ['rate>0.99'],
  },
}

export default function () {
  const idx = (__VU * 31 + __ITER) % manifest.poolUsers.length
  const email = manifest.poolUsers[idx]!

  const res = http.post(
    `${BASE_URL}/api/auth/login`,
    JSON.stringify({ email, password: manifest.password }),
    {
      headers: { 'Content-Type': 'application/json' },
      tags: { phase: 'measure', endpoint: 'auth_login' },
    }
  )

  check(res, {
    'login status 200': (r) => r.status === 200,
    'login returns alias': (r) => typeof r.json('alias') === 'string',
    'login sets sg_token cookie': (r) =>
      Boolean(r.cookies?.sg_token?.[0]?.value) ||
      String(r.headers['Set-Cookie'] || '').includes('sg_token='),
  })
}
