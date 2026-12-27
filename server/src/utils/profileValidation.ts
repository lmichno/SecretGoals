import { isGeneratedAlias } from '../services/aliasService.js'
import { HttpError } from './httpError.js'
import { passwordProblem } from './validation.js'

export interface ProfileSettings {
  /** Czy inni widzą moje kamienie milowe w feedzie */
  showMilestones: boolean
  /** Czy ukryć moje wpisy w filtrze „Podobne cele” u innych */
  hideInSimilar: boolean
}

const SETTING_KEYS = ['showMilestones', 'hideInSimilar'] as const

function asRecord(body: unknown): Record<string, unknown> {
  return (typeof body === 'object' && body !== null ? body : {}) as Record<string, unknown>
}

/**
 * Nowy alias z profilu. Tak jak przy rejestracji przyjmujemy tylko format z generatora (ADR-007),
 * więc nikt nie wpisze prawdziwego imienia ani nazwy konta zespołu.
 */
export function parseAliasChange(body: unknown): string {
  const { alias } = asRecord(body)
  if (typeof alias !== 'string' || !isGeneratedAlias(alias)) {
    throw new HttpError(400, 'Popraw zaznaczone pola', {
      alias: 'Niepoprawny alias. Wylosuj nowy.',
    })
  }
  return alias
}

/** Częściowa zmiana ustawień: co najmniej jedno znane pole, każde typu boolean */
export function parseSettings(body: unknown): Partial<ProfileSettings> {
  const data = asRecord(body)
  const settings: Partial<ProfileSettings> = {}
  const fields: Record<string, string> = {}
  for (const key of SETTING_KEYS) {
    const value = data[key]
    if (value === undefined) continue
    if (typeof value === 'boolean') settings[key] = value
    else fields[key] = 'Podaj wartość true albo false'
  }
  if (Object.keys(fields).length > 0) throw new HttpError(400, 'Popraw zaznaczone pola', fields)
  if (Object.keys(settings).length === 0) throw new HttpError(400, 'Brak ustawień do zmiany')
  return settings
}

export interface PasswordChange {
  currentPassword: string
  newPassword: string
}

export function parsePasswordChange(body: unknown): PasswordChange {
  const data = asRecord(body)
  const fields: Record<string, string> = {}

  const currentPassword = typeof data.currentPassword === 'string' ? data.currentPassword : ''
  if (!currentPassword) fields.currentPassword = 'Podaj obecne hasło'

  const newPassword = typeof data.newPassword === 'string' ? data.newPassword : ''
  const problem = newPassword ? passwordProblem(newPassword) : 'Podaj nowe hasło'
  if (problem) fields.newPassword = problem
  else if (newPassword === currentPassword) {
    fields.newPassword = 'Nowe hasło musi być inne niż obecne'
  }

  if (Object.keys(fields).length > 0) throw new HttpError(400, 'Popraw zaznaczone pola', fields)
  return { currentPassword, newPassword }
}
