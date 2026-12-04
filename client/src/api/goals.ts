import { apiRequest } from './client'

export type GoalCategory = 'nalog' | 'finanse' | 'sport' | 'kariera' | 'zdrowie' | 'inne'
export type GoalType = 'daily_streak' | 'amount' | 'weekly_count'
export type GoalStatus = 'active' | 'completed' | 'archived'
export type MilestoneKey = `streak_${number}` | `amount_${number}` | `weeks_${number}` | 'completed'

export interface GoalStats {
  currentStreak: number | null
  longestStreak: number | null
  total: number | null
  percent: number | null
  thisWeekCount: number | null
  doneToday: boolean
  daysToFill: string[]
  nextMilestone: { key: MilestoneKey; at: number } | null
  deadlinePassed: boolean
  supporters: number
}

export interface Goal {
  id: string
  title: string
  description: string | null
  category: GoalCategory
  type: GoalType
  targetValue: number | null
  targetDate: string | null
  isPublic: boolean
  status: GoalStatus
  createdAt: string
  stats: GoalStats
}

export interface CreateGoalInput {
  title: string
  description?: string | null
  targetDate?: string | null
  isPublic?: boolean
  category?: GoalCategory
  type?: GoalType
  targetValue?: number | null
}

export interface UpdateGoalInput {
  targetDate?: string | null
  status?: 'completed' | 'archived'
}

export const CATEGORY_LABELS: Record<GoalCategory, string> = {
  nalog: 'Nałóg',
  finanse: 'Finanse',
  sport: 'Sport',
  kariera: 'Kariera',
  zdrowie: 'Zdrowie',
  inne: 'Inne',
}

export const TYPE_LABELS: Record<GoalType, string> = {
  daily_streak: 'Seria dzienna',
  amount: 'Cel kwotowy',
  weekly_count: 'Licznik tygodniowy',
}

/**
 * GET /api/goals: zwraca listę celów zalogowanego użytkownika, bez zarchiwizowanych (US02)
 */
export function apiGetGoals(): Promise<Goal[]> {
  return apiRequest<Goal[]>('/api/goals', {
    method: 'GET',
  })
}

/**
 * POST /api/goals: tworzy nowy cel (US02)
 */
export function apiCreateGoal(input: CreateGoalInput): Promise<Goal> {
  return apiRequest<Goal>('/api/goals', {
    method: 'POST',
    body: input,
  })
}

/**
 * GET /api/goals/:id: pobiera jeden cel zalogowanego użytkownika
 */
export function apiGetGoal(id: string): Promise<Goal> {
  return apiRequest<Goal>(`/api/goals/${encodeURIComponent(id)}`, {
    method: 'GET',
  })
}

/**
 * PATCH /api/goals/:id: zmiana terminu, ręczne zakończenie albo archiwizacja celu (US03)
 */
export function apiUpdateGoal(id: string, input: UpdateGoalInput): Promise<Goal> {
  return apiRequest<Goal>(`/api/goals/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: input,
  })
}

/**
 * DELETE /api/goals/:id: trwałe usunięcie celu wraz z historią wpisów i postami
 */
export function apiDeleteGoal(id: string): Promise<void> {
  return apiRequest<void>(`/api/goals/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  })
}
