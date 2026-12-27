import { compare, hash } from 'bcryptjs'
import type { Prisma } from '../generated/prisma/client.js'
import { dateToDay, dayToDate, todayInAppZone } from '../domain/days.js'
import { activityStart, buildActivity, type ActivityDay } from '../domain/profileStats.js'
import prisma from '../prisma.js'
import { HttpError } from '../utils/httpError.js'
import type { PasswordChange, ProfileSettings } from '../utils/profileValidation.js'
import {
  ALIAS_TAKEN_ERROR,
  BCRYPT_COST,
  currentUserSelect,
  isUniqueConstraintError,
  type CurrentUser,
} from './authService.js'
import { attachStats, goalSelect } from './goalsService.js'

const settingsSelect = {
  showMilestones: true,
  hideInSimilar: true,
} satisfies Prisma.UserSelect

/** Profil zalogowanego (ADR-025). Bez e-maila: ten zwraca tylko GET /api/auth/me (ADR-007). */
export interface ProfileDto {
  alias: string
  createdAt: Date
  /** false dla kont założonych przez Google: nie mają hasła do zmiany */
  hasPassword: boolean
  settings: ProfileSettings
  stats: {
    activeGoals: number
    completedGoals: number
    /** Najdłuższa seria dni ze wszystkich celów typu „seria dzienna” */
    longestStreakDays: number
    supportReceived: number
    supportGiven: number
  }
  activity: ActivityDay[]
}

export async function getProfile(userId: string, now: Date = new Date()): Promise<ProfileDto> {
  const today = todayInAppZone(now)
  const [user, goals, entries, supportReceived, supportGiven] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: { alias: true, createdAt: true, passwordHash: true, ...settingsSelect },
    }),
    prisma.goal.findMany({ where: { userId }, select: goalSelect }),
    prisma.progressEntry.findMany({
      where: { goal: { userId }, day: { gte: dayToDate(activityStart(today)) } },
      select: { day: true },
    }),
    prisma.support.count({ where: { post: { authorId: userId } } }),
    prisma.support.count({ where: { userId } }),
  ])
  if (!user) throw new HttpError(401, 'Musisz się zalogować')

  const streaks = (await attachStats(goals, now))
    .filter((goal) => goal.type === 'daily_streak')
    .map((goal) => goal.stats.longestStreak ?? 0)

  return {
    alias: user.alias,
    createdAt: user.createdAt,
    hasPassword: user.passwordHash !== null,
    settings: { showMilestones: user.showMilestones, hideInSimilar: user.hideInSimilar },
    stats: {
      activeGoals: goals.filter((g) => g.status === 'active').length,
      completedGoals: goals.filter((g) => g.status === 'completed').length,
      longestStreakDays: Math.max(0, ...streaks),
      supportReceived,
      supportGiven,
    },
    activity: buildActivity(
      entries.map((e) => dateToDay(e.day)),
      today
    ),
  }
}

/** Zapisuje alias wylosowany w profilu. Zajęty daje 409, tak jak przy rejestracji. */
export async function changeAlias(userId: string, alias: string): Promise<CurrentUser> {
  try {
    return await prisma.user.update({
      where: { id: userId },
      data: { alias },
      select: currentUserSelect,
    })
  } catch (error) {
    if (isUniqueConstraintError(error)) throw ALIAS_TAKEN_ERROR()
    throw error
  }
}

export function updateSettings(
  userId: string,
  settings: Partial<ProfileSettings>
): Promise<ProfileSettings> {
  return prisma.user.update({ where: { id: userId }, data: settings, select: settingsSelect })
}

/**
 * Zmiana hasła po podaniu obecnego. Złe obecne hasło to 400 z polem, a nie 401: sesja jest ważna,
 * a klient po 401 wylogowuje użytkownika.
 */
export async function changePassword(
  userId: string,
  { currentPassword, newPassword }: PasswordChange
): Promise<void> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { passwordHash: true },
  })
  if (!user) throw new HttpError(401, 'Musisz się zalogować')
  if (!user.passwordHash) {
    throw new HttpError(409, 'To konto loguje się przez Google i nie ma hasła')
  }
  if (!(await compare(currentPassword, user.passwordHash))) {
    throw new HttpError(400, 'Popraw zaznaczone pola', {
      currentPassword: 'Obecne hasło jest nieprawidłowe',
    })
  }
  await prisma.user.update({
    where: { id: userId },
    data: { passwordHash: await hash(newPassword, BCRYPT_COST) },
  })
}

/**
 * Kopia danych użytkownika do pobrania. Tylko jego własne dane: bez hasha hasła, identyfikatorów
 * Google i bez treści innych osób (przy wsparciach i komentarzach podajemy samo id wpisu).
 */
export async function exportUserData(userId: string, now: Date = new Date()) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      email: true,
      alias: true,
      createdAt: true,
      ...settingsSelect,
      goals: {
        orderBy: { createdAt: 'asc' },
        select: {
          ...goalSelect,
          progressEntries: {
            orderBy: [{ day: 'asc' }, { createdAt: 'asc' }],
            select: {
              day: true,
              kind: true,
              value: true,
              note: true,
              isShared: true,
              createdAt: true,
            },
          },
        },
      },
      posts: {
        orderBy: { createdAt: 'asc' },
        select: {
          id: true,
          type: true,
          milestone: true,
          goalId: true,
          content: true,
          createdAt: true,
        },
      },
      comments: {
        orderBy: { createdAt: 'asc' },
        select: { postId: true, content: true, createdAt: true },
      },
      supports: { orderBy: { createdAt: 'asc' }, select: { postId: true, createdAt: true } },
    },
  })
  if (!user) throw new HttpError(401, 'Musisz się zalogować')

  const { email, alias, createdAt, showMilestones, hideInSimilar, goals, ...community } = user
  return {
    exportedAt: now,
    account: { email, alias, createdAt, settings: { showMilestones, hideInSimilar } },
    goals: goals.map(({ progressEntries, targetDate, ...goal }) => ({
      ...goal,
      targetDate: targetDate ? dateToDay(targetDate) : null,
      progress: progressEntries.map((entry) => ({ ...entry, day: dateToDay(entry.day) })),
    })),
    ...community,
  }
}
