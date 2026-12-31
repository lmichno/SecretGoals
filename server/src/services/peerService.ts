import { addDays, dayToDate, todayInAppZone } from '../domain/days.js'
import { PEER_ACTIVITY_DAYS, pickPeer } from '../domain/peerRules.js'
import prisma from '../prisma.js'
import { HttpError } from '../utils/httpError.js'
import { getPost, respectsMilestoneSetting, type PostDto } from './feedService.js'

export interface PeerDto {
  /** Wpis „Nowy cel” rówieśnika: alias, cel ze statystykami i stan „Wspieram” */
  post: PostDto
  /** Ostatni tekst, który rówieśnik sam pokazał społeczności przy tym celu */
  latestNote: { content: string; createdAt: Date } | null
}

/**
 * Osoba z podobnym celem (US05, ADR-012): aktywny publiczny cel innego użytkownika z tej
 * samej kategorii, z postępem w ostatnich 7 dniach. null = nikt nie pasuje.
 */
export async function findPeer(
  userId: string,
  goalId: string,
  now: Date = new Date()
): Promise<PeerDto | null> {
  const goal = await prisma.goal.findFirst({
    where: { id: goalId, userId },
    select: { id: true, type: true, category: true },
  })
  if (!goal) throw new HttpError(404, 'Nie znaleziono celu')
  if (!goal.category) return null

  const today = todayInAppZone(now)
  const candidates = await prisma.goal.findMany({
    where: {
      userId: { not: userId },
      user: { hideInSimilar: false },
      category: goal.category,
      isPublic: true,
      status: 'active',
      progressEntries: {
        some: { day: { gte: dayToDate(addDays(today, 1 - PEER_ACTIVITY_DAYS)) } },
      },
      posts: { some: { type: 'goal' } },
    },
    select: {
      id: true,
      type: true,
      posts: { where: { type: 'goal' }, select: { id: true }, take: 1 },
    },
  })
  const peer = pickPeer(goal, candidates, today)
  const postId = peer?.posts[0]?.id
  if (!peer || !postId) return null

  const [post, note] = await Promise.all([
    getPost(userId, postId),
    prisma.post.findFirst({
      where: {
        AND: [
          { goalId: peer.id, type: { in: ['progress', 'milestone'] }, content: { not: null } },
          respectsMilestoneSetting(userId),
        ],
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: { content: true, createdAt: true },
    }),
  ])
  return {
    post,
    latestNote: note?.content ? { content: note.content, createdAt: note.createdAt } : null,
  }
}
