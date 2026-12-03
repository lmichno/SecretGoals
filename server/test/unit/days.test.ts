import { describe, expect, it } from 'vitest'
import {
  addDays,
  dateToDay,
  dayToDate,
  parseDay,
  todayInAppZone,
  weekStart,
} from '../../src/domain/days.js'

describe('dni w czasie polskim', () => {
  it('todayInAppZone liczy dzień w Warszawie, nie w UTC', () => {
    expect(todayInAppZone(new Date('2026-11-08T23:30:00Z'))).toBe('2026-11-09')
    expect(todayInAppZone(new Date('2026-11-08T12:00:00Z'))).toBe('2026-11-08')
  })

  it('addDays nie gubi ani nie dubluje dnia przy zmianie czasu', () => {
    expect(addDays('2027-03-27', 2)).toBe('2027-03-29')
    expect(addDays('2026-10-24', 2)).toBe('2026-10-26')
    expect(addDays('2026-12-01', -2)).toBe('2026-11-29')
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
  })

  it('weekStart zwraca poniedziałek tygodnia', () => {
    expect(weekStart('2026-12-03')).toBe('2026-11-30')
    expect(weekStart('2026-12-06')).toBe('2026-11-30')
    expect(weekStart('2026-11-30')).toBe('2026-11-30')
    expect(weekStart('2026-12-07')).toBe('2026-12-07')
  })

  it('dayToDate i dateToDay zamieniają dzień na północ UTC i z powrotem', () => {
    expect(dayToDate('2026-12-03').toISOString()).toBe('2026-12-03T00:00:00.000Z')
    expect(dateToDay(new Date('2026-12-03T00:00:00.000Z'))).toBe('2026-12-03')
  })

  it('parseDay odrzuca nieistniejące dni', () => {
    expect(parseDay('2026-02-30')).toBeNull()
    expect(parseDay('3.12.2026')).toBeNull()
    expect(parseDay('2026-12-03')?.toISOString()).toBe('2026-12-03T00:00:00.000Z')
  })
})
