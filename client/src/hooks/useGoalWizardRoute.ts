import { useCallback, useMemo } from 'react'
import { useLocation, useMatch, useNavigate } from 'react-router'
import { WIZARD_STEPS } from '../utils/goalWizard'

const WIZARD_PATH = '/cele/nowy'

interface WizardHistoryState {
  /** Ile wpisów historii dzieli ten krok od ekranu, z którego otwarto kreator. */
  depth?: number
  /** Poprzedni wpis historii to krok kreatora, więc „Wróć” może się do niego cofnąć. */
  fromStep?: boolean
  /** Krok otwarty z podsumowania: po poprawce wracamy do podsumowania. */
  editing?: boolean
}

export interface GoalWizardRoute {
  isOpen: boolean
  stepIndex: number
  editing: boolean
  open: (options?: { atSummary?: boolean }) => void
  goToStep: (index: number, options?: { editing?: boolean }) => void
  replaceStep: (index: number) => void
  back: () => void
  close: () => void
}

function stepUrl(index: number): string {
  return `${WIZARD_PATH}?krok=${index + 1}`
}

/**
 * Krok kreatora trzymamy w adresie, a każdy krok to wpis w historii przeglądarki. Dzięki temu
 * gest „wstecz” w telefonie cofa o jeden krok zamiast wyrzucać z kreatora.
 */
export function useGoalWizardRoute(): GoalWizardRoute {
  const isOpen = useMatch(WIZARD_PATH) !== null
  const location = useLocation()
  const navigate = useNavigate()

  const state = (isOpen ? location.state : null) as WizardHistoryState | null
  const depth = state?.depth
  const fromStep = state?.fromStep ?? false
  const editing = state?.editing ?? false

  const requested = Number(new URLSearchParams(location.search).get('krok') ?? 1)
  const stepIndex = Number.isInteger(requested)
    ? Math.min(Math.max(requested - 1, 0), WIZARD_STEPS.length - 1)
    : 0

  const open = useCallback(
    ({ atSummary = false }: { atSummary?: boolean } = {}) => {
      const next: WizardHistoryState = { depth: 1 }
      void navigate(stepUrl(atSummary ? WIZARD_STEPS.length - 1 : 0), { state: next })
    },
    [navigate]
  )

  const goToStep = useCallback(
    (index: number, options: { editing?: boolean } = {}) => {
      const next: WizardHistoryState = {
        depth: depth === undefined ? undefined : depth + 1,
        fromStep: true,
        editing: options.editing,
      }
      void navigate(stepUrl(index), { state: next })
    },
    [navigate, depth]
  )

  const replaceStep = useCallback(
    (index: number) => {
      const next: WizardHistoryState = { depth, fromStep }
      void navigate(stepUrl(index), { state: next, replace: true })
    },
    [navigate, depth, fromStep]
  )

  const back = useCallback(() => {
    if (fromStep) void navigate(-1)
    else replaceStep(Math.max(stepIndex - 1, 0))
  }, [navigate, fromStep, replaceStep, stepIndex])

  const close = useCallback(() => {
    if (depth !== undefined) void navigate(-depth)
    else void navigate('/cele', { replace: true })
  }, [navigate, depth])

  return useMemo(
    () => ({ isOpen, stepIndex, editing, open, goToStep, replaceStep, back, close }),
    [isOpen, stepIndex, editing, open, goToStep, replaceStep, back, close]
  )
}
