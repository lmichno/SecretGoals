import { describe, expect, it } from 'vitest'
import type { GoalType } from '../../src/domain/goalRules.js'
import { HttpError } from '../../src/utils/httpError.js'
import { parseProgressInput } from '../../src/utils/progressValidation.js'

const NOW = new Date('2026-12-03T12:00:00Z')
const OLD = new Date('2026-09-01T10:00:00Z')

const goal = (type: GoalType, createdAt = OLD) => ({ type, createdAt })

function fieldErrors(body: unknown, type: GoalType = 'daily_streak', createdAt = OLD) {
  try {
    parseProgressInput(body, goal(type, createdAt), NOW)
  } catch (error) {
    expect(error).toBeInstanceOf(HttpError)
    expect((error as HttpError).status).toBe(400)
    expect((error as HttpError).message).toBe('Popraw zaznaczone pola')
    return (error as HttpError).fields
  }
  throw new Error('parseProgressInput nie rzucił błędu')
}

describe('parseProgressInput', () => {
  it('pusty wpis serii to zaliczony dzisiejszy dzień bez notatki', () => {
    expect(parseProgressInput({}, goal('daily_streak'), NOW)).toEqual({
      kind: 'done',
      value: 1,
      day: new Date('2026-12-03T00:00:00.000Z'),
      note: null,
      shareNote: false,
    })
  })

  it('domyślny rodzaj zależy od typu celu', () => {
    expect(parseProgressInput({}, goal('weekly_count'), NOW).kind).toBe('session')
    expect(parseProgressInput({ amount: 100 }, goal('amount'), NOW).kind).toBe('deposit')
  })

  it('potknięcie jest dozwolone w serii dziennej', () => {
    expect(parseProgressInput({ kind: 'slip' }, goal('daily_streak'), NOW).kind).toBe('slip')
  })

  it('rodzaj spoza typu celu daje błąd', () => {
    expect(fieldErrors({ kind: 'deposit' })).toEqual({ kind: 'Wybierz rodzaj wpisu' })
    expect(fieldErrors({ kind: 'slip', amount: 5 }, 'amount')).toEqual({
      kind: 'Wybierz rodzaj wpisu',
    })
  })

  it('kwota wpłaty jest zaokrąglana do groszy', () => {
    expect(parseProgressInput({ amount: 100.456 }, goal('amount'), NOW).value).toBe(100.46)
  })

  it.each([undefined, 0, 0.004, -5, '100', Number.NaN])('kwota %j jest odrzucana', (amount) => {
    expect(fieldErrors({ amount }, 'amount')).toEqual({ amount: 'Podaj kwotę większą od 0 zł' })
  })

  it('kwota powyżej 10 mln jest odrzucana', () => {
    expect(fieldErrors({ amount: 10_000_001 }, 'amount')).toEqual({
      amount: 'Kwota może wynosić najwyżej 10 000 000 zł',
    })
  })

  it('kwota przy serii jest pomijana', () => {
    expect(parseProgressInput({ amount: 500 }, goal('daily_streak'), NOW).value).toBe(1)
  })

  it('można uzupełnić dwa dni wstecz, trzeciego już nie', () => {
    expect(parseProgressInput({ day: '2026-12-01' }, goal('daily_streak'), NOW).day).toEqual(
      new Date('2026-12-01T00:00:00.000Z')
    )
    expect(fieldErrors({ day: '2026-11-30' })).toEqual({
      day: 'Ten dzień jest już za daleko, żeby go uzupełnić',
    })
  })

  it('przyszły dzień jest odrzucany', () => {
    expect(fieldErrors({ day: '2026-12-04' })).toEqual({
      day: 'Nie można zapisać postępu na przyszły dzień',
    })
  })

  it.each(['2026-02-30', '3.12.2026', 42])('niepoprawna data %j', (day) => {
    expect(fieldErrors({ day })).toEqual({ day: 'Podaj poprawną datę' })
  })

  it('dzień sprzed utworzenia celu jest odrzucany', () => {
    const createdToday = new Date('2026-12-03T08:00:00Z')
    expect(fieldErrors({ day: '2026-12-02' }, 'daily_streak', createdToday)).toEqual({
      day: 'Cel nie istniał jeszcze tego dnia',
    })
  })

  it('"dziś" liczy się w czasie polskim', () => {
    // 23:30 UTC 3 grudnia to już 4 grudnia w Warszawie
    const lateNow = new Date('2026-12-03T23:30:00Z')
    expect(parseProgressInput({}, goal('daily_streak'), lateNow).day).toEqual(
      new Date('2026-12-04T00:00:00.000Z')
    )
  })

  it('notatka jest obcinana, pusta to null', () => {
    expect(parseProgressInput({ note: '  Ciężko o 14:00  ' }, goal('daily_streak'), NOW).note).toBe(
      'Ciężko o 14:00'
    )
    expect(parseProgressInput({ note: '   ' }, goal('daily_streak'), NOW).note).toBeNull()
  })

  it('notatka ma limit 500 znaków i musi być tekstem', () => {
    expect(fieldErrors({ note: 'a'.repeat(501) })).toEqual({
      note: 'Notatka może mieć najwyżej 500 znaków',
    })
    expect(fieldErrors({ note: 5 })).toEqual({ note: 'Notatka musi być tekstem' })
  })

  it('pokazanie notatki kibicom musi być wartością logiczną', () => {
    expect(parseProgressInput({ shareNote: true }, goal('daily_streak'), NOW).shareNote).toBe(true)
    expect(fieldErrors({ shareNote: 'tak' })).toEqual({
      shareNote: 'Wybierz, czy pokazać notatkę kibicom',
    })
  })

  it('zbiera wszystkie błędy naraz', () => {
    expect(Object.keys(fieldErrors({ amount: 0, day: 'x', note: 1 }, 'amount') ?? {})).toEqual([
      'amount',
      'day',
      'note',
    ])
  })
})
