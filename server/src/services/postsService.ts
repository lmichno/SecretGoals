import { NOTE_MAX_LENGTH, type MilestoneKey } from '../domain/progressRules.js'
import prisma from '../prisma.js'
import { HttpError } from '../utils/httpError.js'

/**
 * "Pochwal się społeczności" (US03): tekst użytkownika doklejany do jego posta kamienia milowego
 * (także ukończenia celu), zamiast osobnego posta. Ustawienie i zmiana są dozwolone.
 */
export async function setMilestoneText(
  userId: string,
  postId: string,
  body: unknown
): Promise<{ id: string; milestone: MilestoneKey; content: string | null }> {
  const post = await prisma.post.findFirst({
    where: { id: postId, authorId: userId, type: 'milestone' },
    select: { id: true },
  })
  if (!post) throw new HttpError(404, 'Nie znaleziono wpisu')

  const data = (typeof body === 'object' && body !== null ? body : {}) as Record<string, unknown>
  let content: string | null = null
  if (typeof data.content === 'string') {
    content = data.content.trim() || null
    if (content && content.length > NOTE_MAX_LENGTH) {
      throw new HttpError(400, 'Popraw zaznaczone pola', {
        content: `Wpis może mieć najwyżej ${NOTE_MAX_LENGTH} znaków`,
      })
    }
  } else if (data.content !== undefined && data.content !== null) {
    throw new HttpError(400, 'Popraw zaznaczone pola', { content: 'Wpis musi być tekstem' })
  }

  const updated = await prisma.post.update({
    where: { id: postId },
    data: { content },
    select: { id: true, milestone: true, content: true },
  })
  return { ...updated, milestone: updated.milestone as MilestoneKey }
}
