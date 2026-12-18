import { describe, expect, it } from 'vitest'
import { parseFeedFilter, parsePageQuery } from '../../src/domain/feedRules.js'
import { HttpError } from '../../src/utils/httpError.js'

const opts = { defaultLimit: 20, maxLimit: 50 }

describe('parsePageQuery', () => {
  it('bez parametrów daje domyślny limit i brak kursora', () => {
    expect(parsePageQuery({}, opts)).toEqual({ limit: 20, cursor: null })
  })

  it('przyjmuje limit i kursor', () => {
    expect(parsePageQuery({ limit: '5', cursor: 'abc' }, opts)).toEqual({ limit: 5, cursor: 'abc' })
  })

  it('pusty kursor traktuje jak brak', () => {
    expect(parsePageQuery({ cursor: '' }, opts).cursor).toBeNull()
  })

  it.each(['0', '51', 'abc', '2.5', '-1'])('odrzuca limit %s', (limit) => {
    expect(() => parsePageQuery({ limit }, opts)).toThrow(HttpError)
  })

  it('odrzuca limit podany kilka razy', () => {
    expect(() => parsePageQuery({ limit: ['5', '6'] }, opts)).toThrow(HttpError)
  })
})

describe('parseFeedFilter', () => {
  it('domyślnie zwraca all', () => {
    expect(parseFeedFilter(undefined)).toBe('all')
  })

  it.each(['all', 'similar', 'milestones', 'guides'])('przyjmuje %s', (filter) => {
    expect(parseFeedFilter(filter)).toBe(filter)
  })

  it('odrzuca nieznany filtr kodem 400', () => {
    try {
      parseFeedFilter('xyz')
      expect.unreachable()
    } catch (err) {
      expect(err).toBeInstanceOf(HttpError)
      expect((err as HttpError).status).toBe(400)
    }
  })
})
