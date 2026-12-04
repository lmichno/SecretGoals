import http from 'k6/http'

export const BASE_URL = __ENV.BASE_URL || 'http://127.0.0.1:5050'
export const IS_SMOKE = __ENV.PERF_MODE === 'smoke'

export const manifest = JSON.parse(open('../.perf-manifest.json'))

/**
 * Loguje konto przez POST /api/auth/login i zwraca nagłówek Cookie ("sg_token=...").
 * Jawne przekazanie nagłówka omija blokadę flagi Secure na lokalnym http://127.0.0.1
 * przy serwerze uruchomionym z NODE_ENV=production (authCookie.ts).
 */
export function loginAndGetCookie(email, password = manifest.password) {
  const res = http.post(`${BASE_URL}/api/auth/login`, JSON.stringify({ email, password }), {
    headers: { 'Content-Type': 'application/json' },
    tags: { phase: 'setup', endpoint: 'auth_login_setup' },
  })

  if (res.status !== 200) {
    throw new Error(`Nie udało się zalogować ${email}: status=${res.status}, body=${res.body}`)
  }

  const jarCookie = res.cookies?.sg_token?.[0]?.value
  if (jarCookie) return `sg_token=${jarCookie}`

  const setCookieHeader = res.headers['Set-Cookie'] || res.headers['set-cookie'] || ''
  const match = String(setCookieHeader).match(/sg_token=([^;]+)/)
  if (!match) {
    throw new Error(`Brak ciasteczka sg_token w odpowiedzi logowania dla ${email}`)
  }
  return `sg_token=${match[1]}`
}

export function authParams(cookie, tags = {}) {
  return {
    headers: {
      'Content-Type': 'application/json',
      Cookie: cookie,
    },
    tags: { phase: 'measure', ...tags },
  }
}
