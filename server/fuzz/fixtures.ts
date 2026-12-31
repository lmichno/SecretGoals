import { hashSync } from 'bcryptjs'
import { randomUUID } from 'node:crypto'
import prisma from '../src/prisma.js'
import { signAuthToken } from '../src/services/authService.js'

export const PASSWORD = 'haslo1234'
const PASSWORD_HASH = hashSync(PASSWORD, 10)

/** E-mail drugiego użytkownika. Nie może pojawić się w żadnej odpowiedzi (ADR-007). */
export const OTHER_EMAIL = 'nie-pokazuj-mnie@secretgoals.pl'
export const OWNER_EMAIL = 'fuzz@secretgoals.pl'

const ids = {
  owner: randomUUID(),
  other: randomUUID(),
  streakGoal: randomUUID(),
  amountGoal: randomUUID(),
  entry: randomUUID(),
  ownPost: randomUUID(),
  otherGoal: randomUUID(),
  otherPost: randomUUID(),
  comment: randomUUID(),
}
export type Fixtures = typeof ids

/**
 * Stały stan bazy: moje cele z wpisem i kamieniem milowym oraz cudzy publiczny cel z moim
 * komentarzem. Identyfikatory są te same po każdym odtworzeniu, więc przykład znaleziony
 * przez fuzzer można powtórzyć.
 */
export async function resetFixtures(): Promise<Fixtures> {
  await prisma.user.deleteMany()
  await prisma.user.create({
    data: {
      id: ids.owner,
      email: OWNER_EMAIL,
      alias: 'CichyLis42',
      passwordHash: PASSWORD_HASH,
      goals: {
        create: [
          { id: ids.streakGoal, title: 'Bez papierosa', category: 'nalog' },
          { id: ids.amountGoal, title: 'Poduszka', type: 'amount', targetValue: 1000 },
        ],
      },
    },
  })
  await prisma.user.create({
    data: {
      id: ids.other,
      email: OTHER_EMAIL,
      alias: 'CichyLis43',
      passwordHash: PASSWORD_HASH,
      goals: { create: { id: ids.otherGoal, title: 'Bieganie', category: 'nalog' } },
      posts: { create: { id: ids.otherPost, type: 'goal', goalId: ids.otherGoal } },
    },
  })
  await prisma.progressEntry.create({
    data: {
      id: ids.entry,
      goalId: ids.amountGoal,
      day: new Date(new Date().setUTCHours(0, 0, 0, 0)),
      kind: 'deposit',
      value: 250,
    },
  })
  await prisma.post.create({
    data: {
      id: ids.ownPost,
      type: 'milestone',
      milestone: 'amount_25',
      authorId: ids.owner,
      goalId: ids.amountGoal,
      progressEntryId: ids.entry,
    },
  })
  await prisma.comment.create({
    data: { id: ids.comment, postId: ids.otherPost, authorId: ids.owner, content: 'Trzymaj się' },
  })
  return ids
}

export const ownerCookie = () => `sg_token=${signAuthToken(ids.owner)}`
