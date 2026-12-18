import prisma from '../prisma.js'
import { HttpError } from '../utils/httpError.js'
import { findVisiblePost } from './feedService.js'

export interface SupportState {
  supportCount: number
  supportedByMe: boolean
}

/**
 * „Wspieram” (US04, ADR-023). on=true dodaje wsparcie, on=false je cofa. Oba kierunki są
 * idempotentne, więc ponowienie po błędzie sieci nie odwraca stanu. Własnego wpisu nie wspieramy.
 */
export async function setSupport(
  userId: string,
  postId: string,
  on: boolean
): Promise<SupportState> {
  const post = await findVisiblePost(postId)
  if (post.authorId === userId) throw new HttpError(403, 'Nie możesz wspierać własnego wpisu')

  if (on) {
    // skipDuplicates: dwa równoczesne kliknięcia nie kończą się błędem unikalności
    await prisma.support.createMany({ data: [{ postId, userId }], skipDuplicates: true })
  } else {
    await prisma.support.deleteMany({ where: { postId, userId } })
  }

  const supportCount = await prisma.support.count({ where: { postId } })
  return { supportCount, supportedByMe: on }
}
