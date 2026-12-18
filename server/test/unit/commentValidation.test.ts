import { describe, expect, it } from 'vitest'
import { COMMENT_MAX_LENGTH, parseCommentInput } from '../../src/utils/commentValidation.js'
import { HttpError } from '../../src/utils/httpError.js'

function fieldError(body: unknown): string | undefined {
  try {
    parseCommentInput(body)
  } catch (err) {
    expect(err).toBeInstanceOf(HttpError)
    expect((err as HttpError).status).toBe(400)
    return (err as HttpError).fields?.content
  }
  return undefined
}

describe('parseCommentInput (US04)', () => {
  it('przycina treść', () => {
    expect(parseCommentInput({ content: '  Trzymam kciuki!  ' })).toBe('Trzymam kciuki!')
  })

  it.each([{}, { content: '' }, { content: '   \n ' }, { content: 123 }, { content: null }, null])(
    'pusta albo nie-tekst (%j) daje „Wpisz treść komentarza”',
    (body) => {
      expect(fieldError(body)).toBe('Wpisz treść komentarza')
    }
  )

  it('przyjmuje dokładnie 500 znaków, odrzuca 501', () => {
    expect(parseCommentInput({ content: 'a'.repeat(COMMENT_MAX_LENGTH) })).toHaveLength(500)
    expect(fieldError({ content: 'a'.repeat(501) })).toBe('Komentarz może mieć najwyżej 500 znaków')
  })
})
