import type { Prisma } from '../generated/prisma/client.js'
import { dateToDay, todayInAppZone } from '../domain/days.js'
import {
  MAX_ACTIVE_GOALS,
  type GoalCategory,
  type GoalStatus,
  type GoalType,
} from '../domain/goalRules.js'
import { computeGoalStats, type GoalStats } from '../domain/goalStats.js'
import type { EntryKind } from '../domain/progressRules.js'
import prisma from '../prisma.js'
import { withDbRetry } from '../utils/dbRetry.js'
import type { UpdateGoalInput } from '../utils/goalValidation.js'
import { HttpError } from '../utils/httpError.js'

export interface CreateGoalInput {
  title: string
  description: string | null
  category: GoalCategory
  type: GoalType
  /** null dla serii dziennej, kwota w PLN albo liczba razy w tygodniu */
  targetValue: number | null
  /** Sam dzień, zapisany jako północ UTC */
  targetDate: Date | null
  isPublic: boolean
}

/** Pola celu zwracane klientowi. Bez userId: właścicielem jest zawsze zalogowany (ADR-008). */
export const goalSelect = {
  id: true,
  title: true,
  description: true,
  category: true,
  type: true,
  targetValue: true,
  targetDate: true,
  isPublic: true,
  status: true,
  createdAt: true,
} satisfies Prisma.GoalSelect

export type GoalRow = Prisma.GoalGetPayload<{ select: typeof goalSelect }>
/** Cel w odpowiedziach API: pola celu i statystyki liczone z historii wpisów (US03, ADR-019) */
export type GoalDto = GoalRow & { stats: GoalStats }

type Db = Prisma.TransactionClient | typeof prisma

/**
 * Dokleja statystyki do celów. Dwa zapytania niezależnie od liczby celów: wpisy wszystkich celów
 * i wsparcie ich postów (kibic to osoba, liczona raz na cel).
 */
export async function attachStats(
  goals: GoalRow[],
  now: Date = new Date(),
  db: Db = prisma
): Promise<GoalDto[]> {
  const ids = goals.map((g) => g.id)
  const [entries, supports] = await Promise.all([
    db.progressEntry.findMany({
      where: { goalId: { in: ids } },
      select: { goalId: true, day: true, kind: true, value: true },
    }),
    db.support.findMany({
      where: { post: { goalId: { in: ids } } },
      select: { userId: true, post: { select: { goalId: true } } },
    }),
  ])
  const today = todayInAppZone(now)

  return goals.map((goal) => {
    const own = entries
      .filter((e) => e.goalId === goal.id)
      .map((e) => ({ day: dateToDay(e.day), kind: e.kind as EntryKind, value: e.value }))
    const supporters = new Set(
      supports.filter((s) => s.post.goalId === goal.id).map((s) => s.userId)
    ).size
    const stats = computeGoalStats(
      { ...goal, type: goal.type as GoalType, status: goal.status as GoalStatus },
      own,
      today,
      supporters
    )
    return { ...goal, stats }
  })
}

/** Cele zalogowanego, najnowsze pierwsze, bez zarchiwizowanych */
export async function findGoalsByUser(userId: string, now: Date = new Date()): Promise<GoalDto[]> {
  const goals = await prisma.goal.findMany({
    where: { userId, status: { not: 'archived' } },
    orderBy: { createdAt: 'desc' },
    select: goalSelect,
  })
  return attachStats(goals, now)
}

/** Jeden cel zalogowanego albo null (także gdy cel należy do kogoś innego) */
export async function findOwnGoal(
  userId: string,
  goalId: string,
  now: Date = new Date()
): Promise<GoalDto | null> {
  const goal = await prisma.goal.findFirst({ where: { id: goalId, userId }, select: goalSelect })
  if (!goal) return null
  const [withStats] = await attachStats([goal], now)
  return withStats ?? null
}

/**
 * Wpis "Nowy cel" w Społeczności (ADR-011: post typu goal tworzy serwis, nie klient).
 * Treść posta bierzemy z celu przy odczycie feedu, więc content zostaje pusty.
 * Osobna funkcja, bo użyje jej też późniejsza zmiana widoczności celu.
 */
export function createGoalPost(tx: Prisma.TransactionClient, userId: string, goalId: string) {
  return tx.post.create({ data: { type: 'goal', authorId: userId, goalId } })
}

/**
 * Tworzy cel (US02). Cel i jego post zapisujemy w jednej transakcji, żeby publiczny cel
 * nigdy nie został bez wpisu w feedzie. Rzuca 409 po przekroczeniu limitu aktywnych celów.
 */
export async function createGoal(userId: string, input: CreateGoalInput): Promise<GoalDto> {
  const created = await withDbRetry(
    () =>
      prisma.$transaction(async (tx) => {
        // Blokada wiersza użytkownika pilnuje limitu aktywnych celów przy równoczesnych żądaniach w PostgreSQL.
        await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${userId} FOR UPDATE`
        const activeGoals = await tx.goal.count({ where: { userId, status: 'active' } })
        if (activeGoals >= MAX_ACTIVE_GOALS) {
          throw new HttpError(
            409,
            `Możesz mieć najwyżej ${MAX_ACTIVE_GOALS} aktywnych celów. Zakończ albo zarchiwizuj któryś, żeby dodać nowy.`
          )
        }

        const goal = await tx.goal.create({
          data: { userId, status: 'active', ...input },
          select: goalSelect,
        })

        if (goal.isPublic) await createGoalPost(tx, userId, goal.id)

        return goal
      }),
    { operation: 'createGoal' }
  )
  const [withStats] = await attachStats([created])
  return withStats as GoalDto
}

/**
 * Decyzja po terminie (US03): przedłużenie terminu, ręczne zakończenie albo archiwizacja.
 * Ręczne zakończenie nie tworzy posta i nie otwiera się samo po usunięciu wpisu (ADR-019).
 */
export async function updateGoal(
  userId: string,
  goalId: string,
  input: UpdateGoalInput,
  now: Date = new Date()
): Promise<GoalDto> {
  const goal = await prisma.goal.findFirst({ where: { id: goalId, userId }, select: goalSelect })
  if (!goal) throw new HttpError(404, 'Nie znaleziono celu')
  if (goal.status === 'archived') throw new HttpError(409, 'Ten cel jest zarchiwizowany')
  const changesActiveOnly = input.targetDate !== undefined || input.status === 'completed'
  if (changesActiveOnly && goal.status !== 'active') {
    throw new HttpError(409, 'Ten cel jest już zakończony')
  }

  const updated = await prisma.goal.update({
    where: { id: goalId },
    data: {
      ...(input.targetDate !== undefined ? { targetDate: input.targetDate } : {}),
      ...(input.status === 'completed' ? { status: 'completed', completedReason: 'manual' } : {}),
      ...(input.status === 'archived' ? { status: 'archived' } : {}),
    },
    select: goalSelect,
  })
  const [withStats] = await attachStats([updated], now)
  return withStats as GoalDto
}

/**
 * Trwale usuwa cel zalogowanego użytkownika wraz z jego wpisami postępu i postami (onDelete: Cascade).
 * Cudzy albo nieistniejący cel daje 404 (ADR-008).
 */
export async function deleteGoal(userId: string, goalId: string): Promise<void> {
  const { count } = await prisma.goal.deleteMany({ where: { id: goalId, userId } })
  if (count === 0) throw new HttpError(404, 'Nie znaleziono celu')
}
