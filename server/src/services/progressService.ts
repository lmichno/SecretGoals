import type { Prisma } from '../generated/prisma/client.js'
import { dateToDay, todayInAppZone, type Day } from '../domain/days.js'
import type { GoalType } from '../domain/goalRules.js'
import { newMilestones } from '../domain/goalStats.js'
import type { EntryKind, MilestoneKey } from '../domain/progressRules.js'
import prisma from '../prisma.js'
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
  const result = await prisma.$transaction(async (tx) => {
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
        const exists = await tx.post.count({ where: { goalId, type: 'milestone', milestone: key } })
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
  })
  return result
}
