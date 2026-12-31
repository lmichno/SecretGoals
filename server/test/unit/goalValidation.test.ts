import { describe, expect, it } from 'vitest'
import { HttpError } from '../../src/utils/httpError.js'
import { parseGoalInput, parseGoalUpdate, todayInAppZone } from '../../src/utils/goalValidation.js'

// Stała data "teraz", żeby testy terminu nie zależały od dnia uruchomienia
const NOW = new Date('2026-11-29T12:00:00Z')

function fieldErrors(body: unknown) {
  try {
    parseGoalInput(body, NOW)
  } catch (error) {
    expect(error).toBeInstanceOf(HttpError)
    expect((error as HttpError).status).toBe(400)
    return (error as HttpError).fields
  }
  throw new Error('parseGoalInput nie rzucił błędu')
}

const amount = (targetValue: unknown) =>
  parseGoalInput({ title: 'x', type: 'amount', targetValue }, NOW).targetValue

const date = (targetDate: string) => parseGoalInput({ title: 'x', targetDate }, NOW).targetDate

describe('todayInAppZone', () => {
  it('liczy dzień w czasie polskim, nie UTC', () => {
    // 23:30 UTC 8 listopada to już 00:30 9 listopada w Warszawie (UTC+1)
    expect(todayInAppZone(new Date('2026-11-08T23:30:00Z'))).toBe('2026-11-09')
    expect(todayInAppZone(new Date('2026-11-08T12:00:00Z'))).toBe('2026-11-08')
  })

  it('uwzględnia czas letni (UTC+2)', () => {
    expect(todayInAppZone(new Date('2026-07-01T22:30:00Z'))).toBe('2026-07-02')
    expect(todayInAppZone(new Date('2026-07-01T21:30:00Z'))).toBe('2026-07-01')
  })
})

describe('parseGoalInput (US02)', () => {
  it('same pole nazwy daje wartości domyślne', () => {
    expect(parseGoalInput({ title: '  Bez cukru ' }, NOW)).toEqual({
      title: 'Bez cukru',
      description: null,
      category: 'inne',
      type: 'daily_streak',
      targetValue: null,
      targetDate: null,
      isPublic: true,
    })
  })

  it('pusty opis zamienia na null, a nietekstowy odrzuca', () => {
    expect(parseGoalInput({ title: 'x', description: '   ' }, NOW).description).toBeNull()
    expect(fieldErrors({ title: 'x', description: 5 })).toEqual({
      description: 'Opis musi być tekstem',
    })
  })

  it('nazwa: 100 znaków przechodzi, 101 nie', () => {
    expect(parseGoalInput({ title: 'a'.repeat(100) }, NOW).title).toHaveLength(100)
    expect(fieldErrors({ title: 'a'.repeat(101) })).toEqual({
      title: 'Nazwa może mieć najwyżej 100 znaków',
    })
  })

  it('zbiera wszystkie błędy naraz', () => {
    expect(fieldErrors({ category: 'x', type: 'y', targetDate: 'jutro', isPublic: 'tak' })).toEqual(
      {
        title: 'Podaj nazwę celu',
        category: 'Wybierz kategorię z listy',
        type: 'Wybierz typ celu',
        targetDate: 'Podaj poprawną datę',
        isPublic: 'Wybierz widoczność',
      }
    )
  })

  it.each([
    [1, 1],
    [7, 7],
  ])('licznik tygodniowy przyjmuje granicę %i', (targetValue, expected) => {
    expect(parseGoalInput({ title: 'x', type: 'weekly_count', targetValue }, NOW).targetValue).toBe(
      expected
    )
  })

  it.each([0, 8, 2.5, '3', null])('licznik tygodniowy odrzuca %j', (targetValue) => {
    expect(fieldErrors({ title: 'x', type: 'weekly_count', targetValue })).toEqual({
      targetValue: 'Podaj liczbę od 1 do 7',
    })
  })

  it('kwota: zaokrągla do groszy, przyjmuje maksimum, odrzuca NaN i Infinity', () => {
    expect(amount(0.004 + 0.006)).toBe(0.01)
    expect(amount(10_000_000)).toBe(10_000_000)
    expect(fieldErrors({ title: 'x', type: 'amount', targetValue: Number.NaN })).toEqual({
      targetValue: 'Podaj kwotę większą od zera',
    })
    expect(fieldErrors({ title: 'x', type: 'amount', targetValue: Infinity })).toEqual({
      targetValue: 'Podaj kwotę większą od zera',
    })
  })

  it('kwota poniżej grosza jest odrzucana, bo po zaokrągleniu dałaby cel 0 zł', () => {
    expect(fieldErrors({ title: 'x', type: 'amount', targetValue: 0.004 })).toEqual({
      targetValue: 'Podaj kwotę większą od zera',
    })
  })

  it('termin: dziś i dokładnie za 5 lat przechodzą', () => {
    expect(date('2026-11-29')).toEqual(new Date('2026-11-29T00:00:00Z'))
    expect(date('2031-11-29')).toEqual(new Date('2031-11-29T00:00:00Z'))
  })

  it.each([
    ['2026-11-28', 'Termin nie może być w przeszłości'],
    ['2031-11-30', 'Termin może być najpóźniej za 5 lat'],
    ['2027-02-29', 'Podaj poprawną datę'],
    ['2027-13-01', 'Podaj poprawną datę'],
    ['29.11.2027', 'Podaj poprawną datę'],
  ])('termin %s jest odrzucany', (targetDate, message) => {
    expect(fieldErrors({ title: 'x', targetDate })).toEqual({ targetDate: message })
  })

  it('29 lutego w roku przestępnym jest poprawny', () => {
    expect(parseGoalInput({ title: 'x', targetDate: '2028-02-29' }, NOW).targetDate).toEqual(
      new Date('2028-02-29T00:00:00Z')
    )
  })

  it('pusty termin traktuje jak brak terminu', () => {
    expect(parseGoalInput({ title: 'x', targetDate: '' }, NOW).targetDate).toBeNull()
    expect(parseGoalInput({ title: 'x', targetDate: null }, NOW).targetDate).toBeNull()
  })

  it('nie przepuszcza pól spoza listy (userId, status)', () => {
    const result = parseGoalInput({ title: 'x', userId: 'cudzy', status: 'completed' }, NOW)

    expect(result).not.toHaveProperty('userId')
    expect(result).not.toHaveProperty('status')
  })
})

function updateErrors(body: unknown) {
  try {
    parseGoalUpdate(body, NOW)
  } catch (error) {
    expect(error).toBeInstanceOf(HttpError)
    expect((error as HttpError).status).toBe(400)
    return (error as HttpError).fields
  }
  throw new Error('parseGoalUpdate nie rzucił błędu')
}

describe('parseGoalUpdate (US03, decyzja po terminie)', () => {
  it('przedłużenie terminu', () => {
    expect(parseGoalUpdate({ targetDate: '2027-01-15' }, NOW)).toEqual({
      targetDate: new Date('2027-01-15T00:00:00.000Z'),
    })
  })

  it('null usuwa termin', () => {
    expect(parseGoalUpdate({ targetDate: null }, NOW)).toEqual({ targetDate: null })
  })

  it('zakończenie i archiwizacja', () => {
    expect(parseGoalUpdate({ status: 'completed' }, NOW)).toEqual({ status: 'completed' })
    expect(parseGoalUpdate({ status: 'archived' }, NOW)).toEqual({ status: 'archived' })
  })

  it('pusta zmiana daje błąd', () => {
    expect(updateErrors({})).toEqual({ status: 'Wybierz, co zrobić z celem' })
  })

  it('status spoza listy daje błąd', () => {
    expect(updateErrors({ status: 'active' })).toEqual({
      status: 'Wybierz: zakończ albo zarchiwizuj',
    })
  })

  it('termin ma reguły z US02', () => {
    expect(updateErrors({ targetDate: '2026-01-01' })).toEqual({
      targetDate: 'Termin nie może być w przeszłości',
    })
    expect(updateErrors({ targetDate: 'jutro' })).toEqual({ targetDate: 'Podaj poprawną datę' })
  })
})
