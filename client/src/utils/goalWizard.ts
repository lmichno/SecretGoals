import type { CreateGoalInput, GoalCategory, GoalType } from '../api/goals'
import { addDaysToDay, formatPln, pluralDays, pluralWeeks } from './progressFormat'

// Limity muszą być takie same jak w server/src/domain/goalRules.ts (ADR-009, docs/api/goals.md).
export const TITLE_MAX_LENGTH = 100
export const DESCRIPTION_MAX_LENGTH = 1000
export const MAX_ACTIVE_GOALS = 5
const MAX_TARGET_YEARS = 5
const AMOUNT_MAX = 10_000_000
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/

/** Kroki kreatora w kolejności przechodzenia; numer w adresie (?krok=) to indeks + 1. */
export const WIZARD_STEPS = [
  'category',
  'title',
  'method',
  'deadline',
  'reason',
  'summary',
] as const
export type WizardStep = (typeof WIZARD_STEPS)[number]

export interface GoalDraft {
  category: GoalCategory | null
  title: string
  type: GoalType
  /** Tekst z pola; na liczbę zamieniamy go dopiero przy zapisie. */
  targetValue: string
  /** false: typ i wartość podpowiada aplikacja; true: użytkownik wybrał je sam. */
  methodTouched: boolean
  targetDate: string
  description: string
  isPublic: boolean
}

export type DraftErrors = Partial<
  Record<'category' | 'title' | 'type' | 'targetValue' | 'targetDate' | 'description', string>
>

/** Na którym kroku jest pole, żeby po błędzie z serwera otworzyć właściwy ekran. */
export const FIELD_STEP: Record<keyof DraftErrors, WizardStep> = {
  category: 'category',
  title: 'title',
  type: 'method',
  targetValue: 'method',
  targetDate: 'deadline',
  description: 'reason',
}

export interface GoalMethod {
  type: GoalType
  targetValue?: number
}

interface GoalSuggestion extends GoalMethod {
  title: string
}

export const GOAL_SUGGESTIONS: Record<GoalCategory, GoalSuggestion[]> = {
  nalog: [
    { title: 'Dzień bez papierosa', type: 'daily_streak' },
    { title: 'Dzień bez alkoholu', type: 'daily_streak' },
    { title: 'Dzień bez hazardu', type: 'daily_streak' },
    { title: 'Bez telefonu przed snem', type: 'daily_streak' },
  ],
  finanse: [
    { title: 'Poduszka finansowa', type: 'amount' },
    { title: 'Spłata karty kredytowej', type: 'amount' },
    { title: 'Odkładanie na wakacje', type: 'amount' },
    { title: 'Dzień bez zbędnych zakupów', type: 'daily_streak' },
  ],
  sport: [
    { title: 'Trening siłowy', type: 'weekly_count', targetValue: 3 },
    { title: 'Bieganie', type: 'weekly_count', targetValue: 3 },
    { title: 'Basen', type: 'weekly_count', targetValue: 2 },
    { title: 'Codzienny spacer', type: 'daily_streak' },
  ],
  kariera: [
    { title: 'Nauka języka', type: 'daily_streak' },
    { title: 'Nauka programowania', type: 'weekly_count', targetValue: 4 },
    { title: 'Wysyłanie CV', type: 'weekly_count', targetValue: 3 },
    { title: 'Praca nad portfolio', type: 'weekly_count', targetValue: 2 },
  ],
  zdrowie: [
    { title: 'Sen przed 23:00', type: 'daily_streak' },
    { title: 'Dwa litry wody dziennie', type: 'daily_streak' },
    { title: 'Medytacja', type: 'daily_streak' },
    { title: 'Domowy obiad', type: 'weekly_count', targetValue: 4 },
  ],
  inne: [
    { title: 'Czytanie książki', type: 'daily_streak' },
    { title: 'Pisanie dziennika', type: 'daily_streak' },
    { title: 'Czas na hobby', type: 'weekly_count', targetValue: 2 },
    { title: 'Telefon do bliskich', type: 'weekly_count', targetValue: 1 },
  ],
}

const CATEGORY_METHOD: Record<GoalCategory, GoalMethod> = {
  nalog: { type: 'daily_streak' },
  finanse: { type: 'amount' },
  sport: { type: 'weekly_count', targetValue: 3 },
  kariera: { type: 'daily_streak' },
  zdrowie: { type: 'daily_streak' },
  inne: { type: 'daily_streak' },
}

/**
 * Podpowiada sposób mierzenia. Najpierw konkret z nazwy („5000 zł”, „3 razy w tygodniu”,
 * „codziennie”), potem gotowa propozycja o tej nazwie, na końcu domyślny typ kategorii.
 */
export function recommendMethod(category: GoalCategory | null, title: string): GoalMethod {
  const text = title.trim().toLowerCase()

  const amount = text.match(/(\d[\d\s]*(?:,\d{1,2})?)\s*(?:zł|pln)/)
  if (amount) {
    const value = parseAmount(amount[1])
    if (value > 0 && value <= AMOUNT_MAX) return { type: 'amount', targetValue: value }
  }

  const weekly = text.match(/(?:^|\D)([1-7])\s*(?:x|razy|raz)\s*(?:w|na)\s*(?:tygodniu|tydzień)/)
  if (weekly) return { type: 'weekly_count', targetValue: Number(weekly[1]) }

  if (/codzien|każdego dnia|dziennie/.test(text)) return { type: 'daily_streak' }

  const suggestion = Object.values(GOAL_SUGGESTIONS)
    .flat()
    .find((s) => s.title.toLowerCase() === text)
  if (suggestion) return { type: suggestion.type, targetValue: suggestion.targetValue }

  return category ? CATEGORY_METHOD[category] : { type: 'daily_streak' }
}

/** Dopóki użytkownik sam nie wybrał sposobu mierzenia, trzymamy się podpowiedzi. */
export function withRecommendedMethod(draft: GoalDraft): GoalDraft {
  if (draft.methodTouched) return draft
  const method = recommendMethod(draft.category, draft.title)
  return {
    ...draft,
    type: method.type,
    targetValue: method.targetValue !== undefined ? formatInputNumber(method.targetValue) : '',
  }
}

export function createDraft(prefill?: Partial<CreateGoalInput>): GoalDraft {
  return {
    category: prefill?.category ?? null,
    title: prefill?.title ?? '',
    type: prefill?.type ?? 'daily_streak',
    targetValue: prefill?.targetValue ? formatInputNumber(prefill.targetValue) : '',
    methodTouched: prefill?.type !== undefined,
    targetDate: prefill?.targetDate ?? '',
    description: prefill?.description ?? '',
    isPublic: prefill?.isPublic ?? true,
  }
}

function formatInputNumber(value: number): string {
  return String(value).replace('.', ',')
}

/** „5 000,50” → 5000.5; pusty albo błędny tekst → NaN. */
function parseAmount(text: string): number {
  const compact = text.replace(/\s/g, '').replace(',', '.')
  return compact ? Math.round(Number(compact) * 100) / 100 : NaN
}

export function draftTargetValue(draft: GoalDraft): number | null {
  if (draft.type === 'daily_streak') return null
  const value = parseAmount(draft.targetValue)
  return Number.isNaN(value) ? null : value
}

export function maxTargetDay(today: string): string {
  const year = Number(today.slice(0, 4)) + MAX_TARGET_YEARS
  return `${year}${today.slice(4)}`
}

export function validateStep(step: WizardStep, draft: GoalDraft, today: string): DraftErrors {
  switch (step) {
    case 'category':
      return draft.category ? {} : { category: 'Wybierz kategorię' }
    case 'title': {
      const length = draft.title.trim().length
      if (length === 0) return { title: 'Podaj nazwę celu' }
      if (length > TITLE_MAX_LENGTH) {
        return { title: `Nazwa może mieć najwyżej ${TITLE_MAX_LENGTH} znaków` }
      }
      return {}
    }
    case 'method': {
      const value = draftTargetValue(draft)
      if (draft.type === 'amount') {
        if (value === null || value <= 0) return { targetValue: 'Podaj kwotę większą od zera' }
        if (value > AMOUNT_MAX) {
          return { targetValue: 'Kwota może wynosić najwyżej 10 000 000 zł' }
        }
      }
      if (draft.type === 'weekly_count') {
        if (value === null || !Number.isInteger(value) || value < 1 || value > 7) {
          return { targetValue: 'Wybierz, ile razy w tygodniu' }
        }
      }
      return {}
    }
    case 'deadline':
      if (!draft.targetDate) return {}
      if (!DATE_REGEX.test(draft.targetDate)) return { targetDate: 'Podaj poprawną datę' }
      if (draft.targetDate < today) return { targetDate: 'Termin nie może być w przeszłości' }
      if (draft.targetDate > maxTargetDay(today)) {
        return { targetDate: 'Termin może być najpóźniej za 5 lat' }
      }
      return {}
    case 'reason':
      return draft.description.trim().length > DESCRIPTION_MAX_LENGTH
        ? { description: `Opis może mieć najwyżej ${DESCRIPTION_MAX_LENGTH} znaków` }
        : {}
    case 'summary':
      return {}
  }
}

/** Najdalszy krok, na jaki pozwalają dane, np. po odświeżeniu strony w środku kreatora. */
export function furthestStepIndex(draft: GoalDraft, today: string): number {
  const blocked = WIZARD_STEPS.findIndex(
    (step) => Object.keys(validateStep(step, draft, today)).length > 0
  )
  return blocked === -1 ? WIZARD_STEPS.length - 1 : blocked
}

export function draftToInput(draft: GoalDraft): CreateGoalInput {
  return {
    title: draft.title.trim(),
    description: draft.description.trim() || null,
    category: draft.category ?? 'inne',
    type: draft.type,
    targetValue: draftTargetValue(draft),
    targetDate: draft.targetDate || null,
    isPublic: draft.isPublic,
  }
}

export const DEADLINE_PRESETS = [
  { days: 30, label: '30 dni' },
  { days: 90, label: '3 miesiące' },
  { days: 182, label: 'Pół roku' },
  { days: 365, label: 'Rok' },
] as const

function daysUntil(day: string, today: string): number {
  return Math.round((Date.parse(day) - Date.parse(today)) / 86_400_000)
}

/** Co wybrany termin oznacza w praktyce, np. „Wychodzi około 420 zł miesięcznie”. */
export function describeDeadline(draft: GoalDraft, today: string): string | null {
  if (!draft.targetDate || validateStep('deadline', draft, today).targetDate) return null
  const days = daysUntil(draft.targetDate, today)
  if (days < 1) return null
  const value = draftTargetValue(draft)

  if (draft.type === 'daily_streak') return `To ${pluralDays(days)} do zaliczenia.`
  if (value === null) return null

  const weeks = Math.max(1, Math.round(days / 7))
  if (draft.type === 'weekly_count') {
    const total = weeks * value
    return `To około ${pluralWeeks(weeks)}, razem ${total} ${total === 1 ? 'raz' : 'razy'}.`
  }
  if (days < 14) return `Zostaje ${pluralDays(days)} na zebranie ${formatPln(value)}.`
  if (days < 60) return `Wychodzi około ${formatPln(Math.ceil(value / weeks))} tygodniowo.`
  return `Wychodzi około ${formatPln(Math.ceil(value / (days / 30.44)))} miesięcznie.`
}

export function presetDay(days: number, today: string): string {
  return addDaysToDay(today, days)
}

export function describeMethod(draft: GoalDraft): string {
  const value = draftTargetValue(draft)
  if (draft.type === 'amount' && value !== null) return `Łącznie ${formatPln(value)}`
  if (draft.type === 'weekly_count' && value !== null) {
    return value === 1 ? 'Raz w tygodniu' : `${value} razy w tygodniu`
  }
  return 'Codziennie, liczy się seria'
}
