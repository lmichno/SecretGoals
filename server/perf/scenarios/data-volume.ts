/**
 * Scenariusz 6: Wpływ rozmiaru danych (Data Volume / Payload Scaling).
 * Porównuje zachowanie systemu przy trzech profilach wielkości historii konta (5 celów):
 *   - small:  50 wpisów (10 / cel), 5 wspierających / cel
 *   - medium: 1 000 wpisów (200 / cel), 25 wspierających / cel
 *   - large:  5 000 wpisów (1 000 / cel), 100 wspierających / cel
 * Dodatkowo testuje maksymalny rozmiar notatki (500 znaków) przy zapisie postępu.
 */
import { check } from 'k6'
import http from 'k6/http'
import { Trend } from 'k6/metrics'
import type { Options } from 'k6/options'
import { authParams, BASE_URL, IS_SMOKE, loginAndGetCookie, manifest } from './common.ts'

const STAGE_VUS = IS_SMOKE ? 3 : 10
const STAGE_DURATION = IS_SMOKE ? '8s' : '30s'
const START_MEDIUM = IS_SMOKE ? '10s' : '32s'
const START_LARGE = IS_SMOKE ? '20s' : '64s'

const MAX_NOTE_500 = 'A'.repeat(500)

type ProfileName = 'small' | 'medium' | 'large'

interface VolumeAccount {
  goalId: string
  cookie: string
}

type SetupData = Record<ProfileName, VolumeAccount>

const trends: Record<ProfileName, { goals: Trend; progressRead: Trend; progressWrite: Trend }> = {
  small: {
    goals: new Trend('vol_small_goals_ms', true),
    progressRead: new Trend('vol_small_progress_read_ms', true),
    progressWrite: new Trend('vol_small_progress_write_ms', true),
  },
  medium: {
    goals: new Trend('vol_medium_goals_ms', true),
    progressRead: new Trend('vol_medium_progress_read_ms', true),
    progressWrite: new Trend('vol_medium_progress_write_ms', true),
  },
  large: {
    goals: new Trend('vol_large_goals_ms', true),
    progressRead: new Trend('vol_large_progress_read_ms', true),
    progressWrite: new Trend('vol_large_progress_write_ms', true),
  },
}

export const options: Options = {
  setupTimeout: '60s',
  scenarios: {
    volume_small: {
      executor: 'constant-vus',
      vus: STAGE_VUS,
      duration: STAGE_DURATION,
      startTime: '0s',
      exec: 'runSmall',
    },
    volume_medium: {
      executor: 'constant-vus',
      vus: STAGE_VUS,
      duration: STAGE_DURATION,
      startTime: START_MEDIUM,
      exec: 'runMedium',
    },
    volume_large: {
      executor: 'constant-vus',
      vus: STAGE_VUS,
      duration: STAGE_DURATION,
      startTime: START_LARGE,
      exec: 'runLarge',
    },
  },
  thresholds: {
    'http_req_duration{phase:measure}': ['p(95)<500'],
    vol_small_goals_ms: ['p(95)<200'],
    vol_medium_goals_ms: ['p(95)<300'],
    vol_large_goals_ms: ['p(95)<500'],
    http_req_failed: ['rate<0.01'],
    checks: ['rate>0.99'],
  },
}

export function setup(): SetupData {
  const { small, medium, large } = manifest.volumeProfiles
  return {
    small: { goalId: small.goalId, cookie: loginAndGetCookie(small.email) },
    medium: { goalId: medium.goalId, cookie: loginAndGetCookie(medium.email) },
    large: { goalId: large.goalId, cookie: loginAndGetCookie(large.email) },
  }
}

function measureProfile(profileName: ProfileName, account: VolumeAccount) {
  const { goalId, cookie } = account
  const metricSet = trends[profileName]

  // 1. Odczyt wszystkich 5 celów wraz z przeliczeniem statystyk całej historii (attachStats)
  const goalsRes = http.get(
    `${BASE_URL}/api/goals`,
    authParams(cookie, { endpoint: 'vol_goals_list', profile: profileName })
  )
  metricSet.goals.add(goalsRes.timings.duration)
  check(goalsRes, {
    [`[${profileName}] goals status 200`]: (r) => r.status === 200,
    [`[${profileName}] returns 5 goals`]: (r) => {
      const body = r.json()
      return Array.isArray(body) && body.length === 5
    },
  })

  // 2. Odczyt pierwszej strony historii (kursor 30 elementów — sprawdzamy stałość kosztu)
  const histRes = http.get(
    `${BASE_URL}/api/goals/${goalId}/progress`,
    authParams(cookie, { endpoint: 'vol_progress_read', profile: profileName })
  )
  metricSet.progressRead.add(histRes.timings.duration)
  check(histRes, {
    [`[${profileName}] history status 200`]: (r) => r.status === 200,
  })

  // 3. Zapis wpisu z notatką maksymalnej długości (500 znaków) i sprzątanie
  const addRes = http.post(
    `${BASE_URL}/api/goals/${goalId}/progress`,
    JSON.stringify({
      kind: 'deposit',
      amount: 1,
      note: MAX_NOTE_500,
      shareNote: true,
    }),
    authParams(cookie, { endpoint: 'vol_progress_write', profile: profileName })
  )
  metricSet.progressWrite.add(addRes.timings.duration)
  const addedOk = check(addRes, {
    [`[${profileName}] add progress status 201`]: (r) => r.status === 201,
  })

  if (addedOk) {
    const entryId = String(addRes.json('entry.id'))
    const delRes = http.del(
      `${BASE_URL}/api/goals/${goalId}/progress/${entryId}`,
      null,
      authParams(cookie, { endpoint: 'vol_progress_delete', profile: profileName })
    )
    check(delRes, {
      [`[${profileName}] cleanup progress status 200`]: (r) => r.status === 200,
    })
  }
}

export function runSmall(data: SetupData) {
  measureProfile('small', data.small)
}

export function runMedium(data: SetupData) {
  measureProfile('medium', data.medium)
}

export function runLarge(data: SetupData) {
  measureProfile('large', data.large)
}
