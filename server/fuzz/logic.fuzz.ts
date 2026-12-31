import * as fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { addDays, dateToDay, todayInAppZone } from '../src/domain/days.js'
import { COMMENTS_PAGE, parseFeedFilter, parsePageQuery } from '../src/domain/feedRules.js'
import {
  GOAL_AMOUNT_MAX,
  GOAL_DESCRIPTION_MAX_LENGTH,
  GOAL_TITLE_MAX_LENGTH,
  GOAL_TYPES,
} from '../src/domain/goalRules.js'
import { computeGoalStats, type StatsEntry } from '../src/domain/goalStats.js'
import { BACKFILL_DAYS, ENTRY_KINDS, NOTE_MAX_LENGTH } from '../src/domain/progressRules.js'
import { parseIdToken } from '../src/services/googleOAuthService.js'
import { COMMENT_MAX_LENGTH, parseCommentInput } from '../src/utils/commentValidation.js'
import { parseGoalInput, parseGoalUpdate } from '../src/utils/goalValidation.js'
import { HttpError } from '../src/utils/httpError.js'
import {
  parseAliasChange,
  parsePasswordChange,
  parseSettings,
} from '../src/utils/profileValidation.js'
import { parseProgressInput } from '../src/utils/progressValidation.js'
import { parseCredentials, parseRegistration } from '../src/utils/validation.js'
import { bodyFor, trickyNumber, trickyString, trickyValue } from './arbitraries.js'
import { FUZZ_RUNS, FUZZ_SEED } from './settings.js'

// Czyste funkcje są tanie, więc dostają dużo więcej przypadków niż endpointy
const options = { seed: FUZZ_SEED, numRuns: FUZZ_RUNS * 20 }

/** Wynik parsera albo null po oczekiwanym odrzuceniu (400). Inny wyjątek to błąd. */
function parseOrReject<T>(parse: () => T): T | null {
  try {
    return parse()
  } catch (error) {
    if (error instanceof HttpError && error.status === 400) return null
    throw error
  }
}

/** Sprawdza własność na losowych danych; przy błędzie fast-check wypisuje najmniejszy przykład */
async function always<T>(arb: fc.Arbitrary<T>, check: (value: T) => void) {
  await fc.assert(
    fc.property(arb, (value) => {
      check(value)
    }),
    options
  )
}

const goalBody = bodyFor({
  title: trickyString,
  description: trickyString,
  category: fc.constantFrom('nalog', 'sport'),
  type: fc.constantFrom(...GOAL_TYPES),
  targetValue: trickyNumber,
  isPublic: fc.boolean(),
})

describe(`fuzzing walidacji (FUZZ_SEED=${FUZZ_SEED})`, () => {
  it('parseGoalInput: przyjęty cel zawsze mieści się w regułach', async () => {
    await always(goalBody, (body) => {
      const goal = parseOrReject(() => parseGoalInput(body))
      if (!goal) return
      expect(goal.title.length).toBeGreaterThan(0)
      expect(goal.title.length).toBeLessThanOrEqual(GOAL_TITLE_MAX_LENGTH)
      expect(goal.description?.length ?? 0).toBeLessThanOrEqual(GOAL_DESCRIPTION_MAX_LENGTH)
      if (goal.type === 'amount') {
        expect(goal.targetValue).toBeGreaterThanOrEqual(0.01)
        expect(goal.targetValue).toBeLessThanOrEqual(GOAL_AMOUNT_MAX)
      }
    })
  })

  it('parseGoalUpdate: zmienia tylko termin i status', async () => {
    const body = bodyFor({ targetDate: trickyValue, status: trickyValue })
    await always(body, (value) => {
      const update = parseOrReject(() => parseGoalUpdate(value))
      if (!update) return
      expect(['targetDate', 'status']).toEqual(expect.arrayContaining(Object.keys(update)))
      if (update.targetDate) expect(Number.isNaN(update.targetDate.getTime())).toBe(false)
    })
  })

  it('parseProgressInput: przyjęty wpis ma dodatnią wartość i dzień z dozwolonego okna', async () => {
    const createdAt = new Date('2026-01-01T12:00:00Z')
    const body = bodyFor({ amount: trickyNumber, note: trickyString, shareNote: fc.boolean() })
    await always(fc.tuple(fc.constantFrom(...GOAL_TYPES), body), ([type, value]) => {
      const entry = parseOrReject(() => parseProgressInput(value, { type, createdAt }))
      if (!entry) return
      const today = todayInAppZone()
      expect(entry.value).toBeGreaterThanOrEqual(0.01)
      expect(entry.value).toBeLessThanOrEqual(GOAL_AMOUNT_MAX)
      expect(dateToDay(entry.day) <= today).toBe(true)
      expect(dateToDay(entry.day) >= addDays(today, -BACKFILL_DAYS)).toBe(true)
      expect(entry.note?.length ?? 0).toBeLessThanOrEqual(NOTE_MAX_LENGTH)
    })
  })

  it('konto i profil: dowolne dane są przyjęte albo odrzucone kodem 400', async () => {
    const body = bodyFor({
      email: fc.oneof(fc.emailAddress(), trickyValue),
      password: trickyString,
      alias: fc.oneof(fc.constant('CichyLis42'), trickyValue),
      currentPassword: trickyString,
      newPassword: trickyString,
      showMilestones: trickyValue,
    })
    await always(body, (value) => {
      const credentials = parseOrReject(() => parseRegistration(value))
      if (credentials) expect(Buffer.byteLength(credentials.password)).toBeLessThanOrEqual(72)
      parseOrReject(() => parseCredentials(value, { checkPasswordRules: false }))
      parseOrReject(() => parseAliasChange(value))
      parseOrReject(() => parsePasswordChange(value))
      parseOrReject(() => parseSettings(value))
    })
  })

  it('komentarze i query feedu: przyjęte wartości mieszczą się w limitach', async () => {
    const body = bodyFor({ content: trickyString })
    const query = fc.record({ limit: trickyValue, cursor: trickyValue, filter: trickyValue })
    await always(fc.tuple(body, query), ([comment, page]) => {
      const content = parseOrReject(() => parseCommentInput(comment))
      if (content !== null) {
        expect(content.length).toBeGreaterThan(0)
        expect(content.length).toBeLessThanOrEqual(COMMENT_MAX_LENGTH)
      }
      const parsed = parseOrReject(() => parsePageQuery(page, COMMENTS_PAGE))
      if (parsed) expect(parsed.limit).toBeGreaterThanOrEqual(1)
      if (parsed) expect(parsed.limit).toBeLessThanOrEqual(COMMENTS_PAGE.maxLimit)
      parseOrReject(() => parseFeedFilter(page.filter))
    })
  })

  it('parseIdToken: uszkodzony token Google zawsze daje kontrolowany błąd', async () => {
    const encode = (value: unknown) =>
      Buffer.from(JSON.stringify(value) ?? '').toString('base64url')
    const token = fc.oneof(
      trickyString,
      trickyValue.map((payload) => `x.${encode(payload)}.x`)
    )
    await always(token, (value) => {
      // Żaden losowy token nie ma poprawnego wydawcy, więc każdy musi zostać odrzucony.
      // TypeError oznaczałby, że parser założył kształt danych, którego nie sprawdził.
      let error: unknown
      try {
        parseIdToken(value, 'client')
      } catch (caught) {
        error = caught
      }
      expect(error).toBeInstanceOf(Error)
      expect(error).not.toBeInstanceOf(TypeError)
    })
  })

  it('computeGoalStats: statystyki dowolnej historii są skończone i nieujemne', async () => {
    const today = todayInAppZone()
    const entry: fc.Arbitrary<StatsEntry> = fc.record({
      day: fc.integer({ min: -400, max: 0 }).map((n) => addDays(today, n)),
      kind: fc.constantFrom(...ENTRY_KINDS),
      value: fc.integer({ min: 1, max: GOAL_AMOUNT_MAX * 100 }).map((grosze) => grosze / 100),
    })
    const goal = fc.record({
      type: fc.constantFrom(...GOAL_TYPES),
      targetValue: fc.integer({ min: 1, max: 7 }),
      targetDate: fc.constantFrom(null, new Date()),
      status: fc.constantFrom('active' as const, 'completed' as const, 'archived' as const),
      createdAt: fc.integer({ min: 0, max: 400 }).map((n) => new Date(Date.now() - n * 86_400_000)),
    })
    const history = fc.tuple(goal, fc.array(entry, { maxLength: 40 }))

    await fc.assert(
      fc.property(history, ([value, entries]) => {
        const stats = computeGoalStats(value, entries, today, 0)
        for (const n of [stats.currentStreak, stats.longestStreak, stats.total, stats.percent]) {
          if (n === null) continue
          expect(Number.isFinite(n)).toBe(true)
          expect(n).toBeGreaterThanOrEqual(0)
        }
      }),
      { ...options, numRuns: FUZZ_RUNS }
    )
  })
})
