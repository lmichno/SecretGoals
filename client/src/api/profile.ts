import { apiRequest } from './client'

export interface ProfileSettings {
  showMilestones: boolean
  hideInSimilar: boolean
}

export interface ActivityDay {
  /** YYYY-MM-DD, czas polski */
  day: string
  count: number
}

export interface Profile {
  alias: string
  createdAt: string
  /** false: konto założone przez Google, bez hasła */
  hasPassword: boolean
  settings: ProfileSettings
  stats: {
    activeGoals: number
    completedGoals: number
    longestStreakDays: number
    supportReceived: number
    supportGiven: number
  }
  /** Od poniedziałku sprzed 4 tygodni do dziś */
  activity: ActivityDay[]
}

export interface ChangePasswordInput {
  currentPassword: string
  newPassword: string
}

/** GET /api/profile: ustawienia, statystyki i mapa aktywności zalogowanego (ADR-025) */
export function apiGetProfile(): Promise<Profile> {
  return apiRequest<Profile>('/api/profile', { method: 'GET' })
}

/** PATCH /api/profile/alias: zapisuje alias wylosowany przez apiSuggestAlias */
export function apiChangeAlias(alias: string): Promise<{ alias: string }> {
  return apiRequest<{ alias: string }>('/api/profile/alias', { method: 'PATCH', body: { alias } })
}

/** PATCH /api/profile/settings: zmienia podane ustawienia i zwraca wszystkie */
export function apiUpdateSettings(settings: Partial<ProfileSettings>): Promise<ProfileSettings> {
  return apiRequest<ProfileSettings>('/api/profile/settings', { method: 'PATCH', body: settings })
}

/** POST /api/profile/password */
export function apiChangePassword(input: ChangePasswordInput): Promise<void> {
  return apiRequest<void>('/api/profile/password', { method: 'POST', body: input })
}

/** GET /api/profile/export: kopia danych użytkownika */
export function apiExportData(): Promise<unknown> {
  return apiRequest<unknown>('/api/profile/export', { method: 'GET' })
}
