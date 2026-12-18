import { HttpError } from './httpError.js'

/** Limit długości komentarza (ADR-009) */
export const COMMENT_MAX_LENGTH = 500

/**
 * Treść komentarza z body (US04, scenariusz 2). Po trim pusta, brak albo nie-tekst daje 400
 * „Wpisz treść komentarza”, więc pusty komentarz nigdy nie trafia do bazy.
 */
export function parseCommentInput(body: unknown): string {
  const data = (typeof body === 'object' && body !== null ? body : {}) as Record<string, unknown>
  const content = typeof data.content === 'string' ? data.content.trim() : ''
  if (content === '') {
    throw new HttpError(400, 'Popraw zaznaczone pola', { content: 'Wpisz treść komentarza' })
  }
  if (content.length > COMMENT_MAX_LENGTH) {
    throw new HttpError(400, 'Popraw zaznaczone pola', {
      content: `Komentarz może mieć najwyżej ${COMMENT_MAX_LENGTH} znaków`,
    })
  }
  return content
}
