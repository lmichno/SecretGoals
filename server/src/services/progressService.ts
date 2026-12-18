import type { Prisma } from '../generated/prisma/client.js'
import { dateToDay, dayToDate, todayInAppZone, type Day } from '../domain/days.js'
import type { GoalType } from '../domain/goalRules.js'
import { doneRunBounds, milestoneStillReached, newMilestones } from '../domain/goalStats.js'
import { HISTORY_PAGE_SIZE, type EntryKind, type MilestoneKey } from '../domain/progressRules.js'
import prisma from '../prisma.js'
import { withDbRetry } from '../utils/dbRetry.js'
import { HttpError } from '../utils/httpError.js'
import { parseProgressInput } from '../utils/progressValidation.js'
import { attachStats, goalSelect, type GoalDto } from './goalsService.js'

/** Wpis postępu w odpowiedziach API (bez goalId: wpis zawsze czytamy w kontekście celu) */
export interface ProgressEntryDto {
  id: string
  day: Day
  kind: EntryKind
  value: number
  note: string | null
  isShared: boolean
  createdAt: Date
}

/** Co frontend ma uczcić po zapisie: kamień milowy albo ukończenie celu (ADR-019) */
export interface ProgressEvent {
  kind: 'milestone' | 'completed'
  key: MilestoneKey
  /** Post w Społeczności (tylko cel publiczny); do niego trafia tekst "Pochwal się" */
  postId: string | null
}

export const entrySelect = {
  id: true,
  day: true,
  kind: true,
  value: true,
  note: true,
  isShared: true,
  createdAt: true,
} satisfies Prisma.ProgressEntrySelect

type EntryRow = Prisma.ProgressEntryGetPayload<{ select: typeof entrySelect }>

export function toEntryDto(row: EntryRow): ProgressEntryDto {
  return { ...row, day: dateToDay(row.day), kind: row.kind as EntryKind }
}

/** Progi, które mogą wpaść tylko raz na cel (kwota, tygodnie); seria dzienna raz na serię */
function oncePerGoal(key: MilestoneKey): boolean {
  return !key.startsWith('streak_')
}

/**
 * Zapisuje postęp mojego aktywnego celu (US03). Wpis, posty i ukończenie celu powstają w jednej
 * transakcji, a posty wskazują wpis, który je wywołał, więc cofnięcie usuwa je kaskadowo.
 */
export async function addProgress(
  userId: string,
  goalId: string,
  body: unknown,
  now: Date = new Date()
): Promise<{ entry: ProgressEntryDto; goal: GoalDto; events: ProgressEvent[] }> {
  const result = await withDbRetry(
    () =>
      prisma.$transaction(async (tx) => {
        // Blokada wiersza celu serializuje równoczesne zapisy tego samego celu w PostgreSQL
        // (np. podwójne kliknięcie „Zaliczone na dziś” lub równoległe progi/ukończenie).
        await tx.$queryRaw`SELECT "id" FROM "Goal" WHERE "id" = ${goalId} AND "userId" = ${userId} FOR UPDATE`
        const goal = await tx.goal.findFirst({ where: { id: goalId, userId }, select: goalSelect })
        if (!goal) throw new HttpError(404, 'Nie znaleziono celu')
        if (goal.status !== 'active') throw new HttpError(409, 'Ten cel jest już zakończony')

        const type = goal.type as GoalType
        const input = parseProgressInput(body, { type, createdAt: goal.createdAt }, now)

        const before = await tx.progressEntry.findMany({
          where: { goalId },
          select: { day: true, kind: true, value: true },
        })
        const beforeEntries = before.map((e) => ({
          day: dateToDay(e.day),
          kind: e.kind as EntryKind,
          value: e.value,
        }))
        const day = dateToDay(input.day)
        if (type === 'daily_streak' && beforeEntries.some((e) => e.day === day)) {
          throw new HttpError(409, 'Ten dzień jest już zapisany')
        }

        const isShared = input.shareNote && goal.isPublic && input.note !== null
        const entry = await tx.progressEntry.create({
          data: {
            goalId,
            day: input.day,
            kind: input.kind,
            value: input.value,
            note: input.note,
            isShared,
          },
          select: entrySelect,
        })

        const keys = newMilestones(
          { ...goal, type, status: 'active' },
          beforeEntries,
          { day, kind: input.kind, value: input.value },
          todayInAppZone(now)
        )

        const events: ProgressEvent[] = []
        const reached: MilestoneKey[] = []
        for (const key of keys) {
          if (goal.isPublic && oncePerGoal(key)) {
            const exists = await tx.post.count({
              where: { goalId, type: 'milestone', milestone: key },
            })
            if (exists > 0) continue
          }
          if (goal.isPublic && !oncePerGoal(key)) {
            // Seria: raz na ciąg dni. Post tego progu w tym samym ciągu (np. po usunięciu i ponownym
            // uzupełnieniu dnia) znaczy, że próg już wpadł.
            const run = doneRunBounds([...beforeEntries, { day, kind: input.kind, value: 1 }], day)
            const exists = await tx.post.count({
              where: {
                goalId,
                type: 'milestone',
                milestone: key,
                progressEntry: { day: { gte: dayToDate(run.start), lte: dayToDate(run.end) } },
              },
            })
            if (exists > 0) continue
          }
          reached.push(key)
        }

        // Udostępniona notatka trafia do posta najwyższego progu, a bez progu staje się meldunkiem
        const noteOwner = reached.at(-1)
        for (const key of reached) {
          let postId: string | null = null
          if (goal.isPublic) {
            const post = await tx.post.create({
              data: {
                type: 'milestone',
                authorId: userId,
                goalId,
                progressEntryId: entry.id,
                milestone: key,
                content: isShared && key === noteOwner ? input.note : null,
              },
              select: { id: true },
            })
            postId = post.id
          }
          events.push({ kind: key === 'completed' ? 'completed' : 'milestone', key, postId })
        }
        if (isShared && reached.length === 0) {
          await tx.post.create({
            data: {
              type: 'progress',
              authorId: userId,
              goalId,
              progressEntryId: entry.id,
              content: input.note,
            },
          })
        }

        let updatedGoal = goal
        if (keys.includes('completed')) {
          updatedGoal = await tx.goal.update({
            where: { id: goalId },
            data: { status: 'completed', completedReason: 'target' },
            select: goalSelect,
          })
        }

        const [withStats] = await attachStats([updatedGoal], now, tx)
        return { entry: toEntryDto(entry), goal: withStats as GoalDto, events }
      }),
    { operation: 'addProgress' }
  )
  return result
}

/**
 * Usuwa wpis mojego celu (Cofnij, "−", historia). Posty wywołane wpisem znikają kaskadowo.
 * Cel kwotowy ukończony automatycznie wraca do aktywnych, gdy suma spadnie poniżej celu.
 */
export async function deleteProgress(
  userId: string,
  goalId: string,
  entryId: string,
  now: Date = new Date()
): Promise<{ goal: GoalDto }> {
  return withDbRetry(
    () =>
      prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT "id" FROM "Goal" WHERE "id" = ${goalId} AND "userId" = ${userId} FOR UPDATE`
        const goal = await tx.goal.findFirst({
          where: { id: goalId, userId },
          select: { ...goalSelect, completedReason: true },
        })
        if (!goal) throw new HttpError(404, 'Nie znaleziono celu')
        const entry = await tx.progressEntry.findFirst({ where: { id: entryId, goalId } })
        if (!entry) throw new HttpError(404, 'Nie znaleziono wpisu')
        if (goal.status === 'archived') throw new HttpError(409, 'Ten cel jest zarchiwizowany')

        // Posty progów, które po usunięciu wpisu nadal są prawdziwe (np. 25% po cofnięciu starszej
        // wpłaty), przepinamy na najnowszy pozostały wpis, żeby nie zniknęły kaskadowo.
        const linked = await tx.post.findMany({
          where: { progressEntryId: entryId, type: 'milestone' },
          select: { id: true, milestone: true, content: true },
        })
        if (linked.length > 0) {
          const remaining = await tx.progressEntry.findMany({
            where: { goalId, id: { not: entryId } },
            orderBy: [{ day: 'desc' }, { createdAt: 'desc' }],
            select: { id: true, day: true, kind: true, value: true },
          })
          const rules = { ...goal, type: goal.type as GoalType, status: 'active' as const }
          const statsEntries = remaining.map((e) => ({
            day: dateToDay(e.day),
            kind: e.kind as EntryKind,
            value: e.value,
          }))
          const newest = remaining[0]
          for (const post of linked) {
            const key = post.milestone as MilestoneKey
            if (newest && milestoneStillReached(rules, statsEntries, key)) {
              // Notatka usuwanego wpisu nie zostaje w Społeczności; tekst "Pochwal się" zostaje
              const dropNote = entry.isShared && post.content === entry.note
              await tx.post.update({
                where: { id: post.id },
                data: { progressEntryId: newest.id, ...(dropNote ? { content: null } : {}) },
              })
            }
          }
        }

        await tx.progressEntry.delete({ where: { id: entryId } })

        let updated = await tx.goal.findUniqueOrThrow({ where: { id: goalId }, select: goalSelect })
        if (goal.status === 'completed' && goal.completedReason === 'target') {
          const deposits = await tx.progressEntry.findMany({
            where: { goalId, kind: 'deposit' },
            select: { value: true },
          })
          const total = deposits.reduce((sum, d) => sum + Math.round(d.value * 100), 0)
          if (total < Math.round((goal.targetValue ?? 0) * 100)) {
            updated = await tx.goal.update({
              where: { id: goalId },
              data: { status: 'active', completedReason: null },
              select: goalSelect,
            })
            await tx.post.deleteMany({
              where: { goalId, type: 'milestone', milestone: 'completed' },
            })
          }
        }

        const [withStats] = await attachStats([updated], now, tx)
        return { goal: withStats as GoalDto }
      }),
    { operation: 'deleteProgress' }
  )
}

/** Historia mojego celu od najnowszych wpisów, stronicowana kursorem (id ostatniego wpisu) */
export async function listProgress(
  userId: string,
  goalId: string,
  cursor?: string
): Promise<{ items: ProgressEntryDto[]; nextCursor: string | null }> {
  const goal = await prisma.goal.findFirst({ where: { id: goalId, userId }, select: { id: true } })
  if (!goal) throw new HttpError(404, 'Nie znaleziono celu')

  const rows = await prisma.progressEntry.findMany({
    where: { goalId },
    orderBy: [{ day: 'desc' }, { createdAt: 'desc' }, { id: 'desc' }],
    take: HISTORY_PAGE_SIZE + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    select: entrySelect,
  })
  const page = rows.slice(0, HISTORY_PAGE_SIZE)
  const nextCursor = rows.length > HISTORY_PAGE_SIZE ? (page.at(-1)?.id ?? null) : null
  return { items: page.map(toEntryDto), nextCursor }
}
