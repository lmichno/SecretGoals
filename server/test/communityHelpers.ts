import { loggedInAgent, prisma } from './helpers.js'

export type Agent = Awaited<ReturnType<typeof loggedInAgent>>['agent']

/** Tworzy cel przez API i zwraca id celu i jego posta „Nowy cel” (null dla prywatnego) */
export async function createGoal(
  agent: Agent,
  body: Record<string, unknown> = {}
): Promise<{ goalId: string; postId: string | null }> {
  const res = await agent
    .post('/api/goals')
    .send({ title: 'Zero nikotyny', category: 'nalog', ...body })
  if (res.status !== 201) throw new Error(`Tworzenie celu w teście: ${res.status}`)
  const post = await prisma.post.findFirst({ where: { goalId: res.body.id, type: 'goal' } })
  return { goalId: res.body.id as string, postId: post?.id ?? null }
}

/** Poradnik konta zespołu (ADR-011), tworzony bezpośrednio w bazie */
export async function createGuide(content = 'Jak przetrwać pierwszy tydzień') {
  const team = await prisma.user.upsert({
    where: { alias: 'ZespolSecretGoals' },
    update: {},
    create: { alias: 'ZespolSecretGoals', role: 'team' },
  })
  const post = await prisma.post.create({ data: { type: 'guide', authorId: team.id, content } })
  return post.id
}
