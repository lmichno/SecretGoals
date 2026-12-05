/**
 * Scenariusz 7: Rampa do załamania (Stress test) dla GET /api/goals.
 * Plan testów: rampa 10 → 200 VU w 3 minuty; zapisujemy liczbę VU, przy której p95 przekracza 1 s.
 * Metryki zbierane osobno dla przedziałów VU (1-50, 51-100, 101-150, 151-200) oraz próg > 1000 ms.
 */
import { check } from 'k6'
import exec from 'k6/execution'
import http from 'k6/http'
import { Trend } from 'k6/metrics'
import type { Options } from 'k6/options'
import { authParams, BASE_URL, IS_SMOKE, loginAndGetCookie, manifest } from './common.ts'

interface SetupData {
  cookies: string[]
}

const band1 = new Trend('ramp_vu_001_050_ms', true)
const band2 = new Trend('ramp_vu_051_100_ms', true)
const band3 = new Trend('ramp_vu_101_150_ms', true)
const band4 = new Trend('ramp_vu_151_200_ms', true)
const vuOver1000Ms = new Trend('ramp_over_1000ms_vu')

export const options: Options = {
  setupTimeout: '90s',
  stages: IS_SMOKE
    ? [
        { duration: '5s', target: 10 },
        { duration: '5s', target: 30 },
        { duration: '5s', target: 50 },
      ]
    : [
        { duration: '20s', target: 10 },
        { duration: '40s', target: 50 },
        { duration: '40s', target: 100 },
        { duration: '40s', target: 150 },
        { duration: '40s', target: 200 },
      ],
  // Test stresowy ma znaleźć punkt załamania — nie przerywamy rampowania przy przekroczeniu progu
  thresholds: {
    'http_req_duration{phase:measure}': [{ threshold: 'p(95)<1000', abortOnFail: false }],
    http_req_failed: [{ threshold: 'rate<0.01', abortOnFail: false }],
  },
}

export function setup(): SetupData {
  const count = IS_SMOKE ? 10 : 50
  const cookies = manifest.poolUsers.slice(0, count).map((email) => loginAndGetCookie(email))
  return { cookies }
}

export default function (data: SetupData) {
  const cookie = data.cookies[(__VU - 1) % data.cookies.length]!
  const res = http.get(`${BASE_URL}/api/goals`, authParams(cookie, { endpoint: 'goals_stress' }))

  check(res, {
    'stress goals status 200': (r) => r.status === 200,
  })

  const activeVus = exec.instance.vusActive
  const dur = res.timings.duration

  if (activeVus <= 50) band1.add(dur)
  else if (activeVus <= 100) band2.add(dur)
  else if (activeVus <= 150) band3.add(dur)
  else band4.add(dur)

  if (dur > 1000) {
    vuOver1000Ms.add(activeVus)
  }
}
