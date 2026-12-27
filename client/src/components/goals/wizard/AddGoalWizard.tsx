import { useEffect, useRef, useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import { AlertTriangle, ArrowLeft, ArrowRight, Check, Loader2, Target, X } from 'lucide-react'
import { AnimatePresence, motion, type Variants } from 'motion/react'
import { ApiError } from '../../../api/client'
import { apiCreateGoal, type CreateGoalInput, type Goal } from '../../../api/goals'
import type { GoalWizardRoute } from '../../../hooks/useGoalWizardRoute'
import { enter, exit } from '../../../lib/motion'
import {
  FIELD_STEP,
  MAX_ACTIVE_GOALS,
  WIZARD_STEPS,
  createDraft,
  draftToInput,
  furthestStepIndex,
  validateStep,
  withRecommendedMethod,
  type DraftErrors,
  type GoalDraft,
  type WizardStep,
} from '../../../utils/goalWizard'
import { Button, IconButton, IconTile } from '../../ui'
import { WizardStepContent } from './steps'

interface AddGoalWizardProps {
  route: GoalWizardRoute
  today: string
  /** Konto ma już komplet aktywnych celów, więc mówimy o tym przed wypełnianiem. */
  limitReached: boolean
  initialValues?: Partial<CreateGoalInput>
  onGoalCreated: (goal: Goal) => void
}

interface FormErrorState {
  title: string
  description?: string
}

const LIMIT_MESSAGE =
  'Możesz mieć najwyżej 5 aktywnych celów. Zakończ albo zarchiwizuj któryś, żeby dodać nowy.'
const LAST_STEP = WIZARD_STEPS.length - 1

const stepVariants: Variants = {
  enter: (direction: number) => ({ opacity: 0, x: 48 * direction }),
  center: { opacity: 1, x: 0, transition: enter('base') },
  exit: (direction: number) => ({ opacity: 0, x: -48 * direction, transition: exit('fast') }),
}

/** Pełnoekranowy kreator nowego celu (adres /cele/nowy, ADR-026). */
export function AddGoalWizard(props: AddGoalWizardProps) {
  return createPortal(
    <AnimatePresence>
      {props.route.isOpen && <WizardScreen key="add-goal-wizard" {...props} />}
    </AnimatePresence>,
    document.body
  )
}

/** Blokuje aplikację pod kreatorem i oddaje fokus przyciskowi, który go otworzył. */
function useFullScreenLayer() {
  useEffect(() => {
    const root = document.getElementById('root')
    const previousFocus = document.activeElement as HTMLElement | null
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    root?.setAttribute('inert', '')

    return () => {
      document.body.style.overflow = previousOverflow
      root?.removeAttribute('inert')
      previousFocus?.focus?.()
    }
  }, [])
}

function describeSubmitError(err: unknown): FormErrorState {
  const title = 'Nie udało się zapisać celu'
  if (err instanceof ApiError) {
    if (err.status === 409) return { title: LIMIT_MESSAGE }
    if (err.status === 401) {
      return { title: 'Sesja wygasła', description: 'Zaloguj się ponownie, aby kontynuować.' }
    }
    if (err.status !== 0 && err.status < 500) {
      return { title: err.message || title, description: 'Sprawdź dane i spróbuj ponownie.' }
    }
  }
  return {
    title,
    description: 'Sprawdź połączenie i spróbuj ponownie. Wpisane dane zostały w formularzu.',
  }
}

function isDraftField(key: string): key is keyof DraftErrors {
  return key in FIELD_STEP
}

function WizardScreen({
  route,
  today,
  limitReached,
  initialValues,
  onGoalCreated,
}: AddGoalWizardProps) {
  const [draft, setDraft] = useState<GoalDraft>(() => createDraft(initialValues))
  const [dirty, setDirty] = useState(false)
  const [errors, setErrors] = useState<DraftErrors>({})
  const [formError, setFormError] = useState<FormErrorState | null>(null)
  // Po udanym zapisie zostaje true, żeby w trakcie zamykania nic już nie dało się kliknąć.
  const [submitting, setSubmitting] = useState(false)
  const [confirmingExit, setConfirmingExit] = useState(false)
  const formRef = useRef<HTMLFormElement>(null)

  useFullScreenLayer()

  // Adres może wskazywać krok, na który dane jeszcze nie pozwalają (odświeżenie, „Dalej” przeglądarki).
  const furthest = furthestStepIndex(draft, today)
  const stepIndex = Math.min(route.stepIndex, furthest)
  const { replaceStep } = route
  useEffect(() => {
    if (route.stepIndex > furthest) replaceStep(furthest)
  }, [route.stepIndex, furthest, replaceStep])

  const [shown, setShown] = useState({ stepIndex, direction: 1 })
  if (shown.stepIndex !== stepIndex) {
    setShown({ stepIndex, direction: stepIndex > shown.stepIndex ? 1 : -1 })
    setConfirmingExit(false)
  }

  // Wartości do obsługi zdarzeń, które przychodzą później (zapis, klawisz Escape).
  const routeRef = useRef(route)
  const mountedRef = useRef(true)
  useEffect(() => {
    routeRef.current = route
  }, [route])
  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  const step = WIZARD_STEPS[stepIndex]
  const isSummary = stepIndex === LAST_STEP
  const showLimit = limitReached && !submitting

  const update = (patch: Partial<GoalDraft>) => {
    setDirty(true)
    setDraft((prev) => {
      const next = { ...prev, ...patch }
      const affectsMethod = 'category' in patch || 'title' in patch
      // Przy poprawce z podsumowania nie zmieniamy po cichu tego, co użytkownik już zatwierdził.
      return affectsMethod && !route.editing ? withRecommendedMethod(next) : next
    })
    setErrors({})
  }

  const requestClose = () => {
    if (submitting) return
    if (dirty && !showLimit) setConfirmingExit(true)
    else route.close()
  }

  const requestCloseRef = useRef(requestClose)
  useEffect(() => {
    requestCloseRef.current = requestClose
  })
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') requestCloseRef.current()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  const submit = async () => {
    setFormError(null)
    setSubmitting(true)
    try {
      const goal = await apiCreateGoal(draftToInput(draft))
      onGoalCreated(goal)
      // Użytkownik mógł w międzyczasie wyjść gestem „wstecz”.
      if (mountedRef.current && routeRef.current.isOpen) routeRef.current.close()
    } catch (err: unknown) {
      setSubmitting(false)
      const fields = err instanceof ApiError ? (err.fields ?? {}) : {}
      const known = Object.keys(fields).filter(isDraftField)
      if (known.length > 0) {
        setErrors(Object.fromEntries(known.map((key) => [key, fields[key]])))
        routeRef.current.goToStep(WIZARD_STEPS.indexOf(FIELD_STEP[known[0]]), { editing: true })
      } else {
        setFormError(describeSubmitError(err))
      }
    }
  }

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (submitting) return

    const stepErrors = validateStep(step, draft, today)
    if (Object.keys(stepErrors).length > 0) {
      setErrors(stepErrors)
      formRef.current
        ?.querySelector<HTMLElement>(
          { category: 'input', title: '#sg-gname', method: '#sg-gtarget', deadline: '#sg-gdate' }[
            step as string
          ] ?? 'input'
        )
        ?.focus()
      return
    }
    setErrors({})
    if (isSummary) void submit()
    else if (route.editing) route.back()
    else route.goToStep(stepIndex + 1)
  }

  const editStep = (target: WizardStep) => {
    setFormError(null)
    route.goToStep(WIZARD_STEPS.indexOf(target), { editing: true })
  }

  const nextLabel = route.editing
    ? 'Zapisz zmianę'
    : step === 'reason' && !draft.description.trim()
      ? 'Pomiń'
      : 'Dalej'

  return (
    <motion.dialog
      open
      aria-modal="true"
      aria-labelledby="add-goal-title"
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0, transition: enter('slow') }}
      exit={{ opacity: 0, y: 16, transition: exit('base') }}
      className="fixed inset-0 z-50 m-0 flex h-dvh max-h-none w-full max-w-none flex-col border-none bg-bg p-0 text-text"
    >
      <header className="mx-auto flex w-full max-w-2xl shrink-0 flex-col gap-3.5 px-5 pt-4 lg:pt-8">
        <div className="flex items-center gap-3">
          {stepIndex > 0 && !showLimit ? (
            <IconButton label="Wróć" onClick={route.back} disabled={submitting}>
              <ArrowLeft size={20} aria-hidden="true" />
            </IconButton>
          ) : (
            <span className="size-11 shrink-0" aria-hidden="true" />
          )}
          <div className="flex min-w-0 flex-1 flex-col items-center">
            <span id="add-goal-title" className="text-body font-semibold">
              Nowy cel
            </span>
            {!showLimit && (
              <span className="text-caption text-muted">
                Krok {stepIndex + 1} z {WIZARD_STEPS.length}
              </span>
            )}
          </div>
          <IconButton label="Zamknij kreator" onClick={requestClose} disabled={submitting}>
            <X size={20} aria-hidden="true" />
          </IconButton>
        </div>
        {!showLimit && (
          <div aria-hidden="true" className="grid grid-cols-6 gap-1.5">
            {WIZARD_STEPS.map((name, index) => (
              <span key={name} className="h-1 overflow-hidden rounded-full bg-surface-3">
                <motion.span
                  initial={false}
                  animate={{ scaleX: index <= stepIndex ? 1 : 0 }}
                  transition={enter('slow')}
                  className="block h-full origin-left rounded-full bg-accent"
                />
              </span>
            ))}
          </div>
        )}
      </header>

      {showLimit ? (
        <LimitScreen onClose={route.close} />
      ) : (
        <form
          ref={formRef}
          onSubmit={handleSubmit}
          noValidate
          className="flex min-h-0 flex-1 flex-col"
        >
          <div className="relative min-h-0 flex-1 overflow-hidden">
            <AnimatePresence mode="wait" initial={false} custom={shown.direction}>
              <motion.div
                key={step}
                custom={shown.direction}
                variants={stepVariants}
                initial="enter"
                animate="center"
                exit="exit"
                className="h-full overflow-y-auto"
              >
                <div className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-5 pt-7 pb-8 lg:pt-14">
                  <WizardStepContent
                    stepIndex={stepIndex}
                    draft={draft}
                    errors={errors}
                    today={today}
                    submitting={submitting}
                    onChange={update}
                    onEdit={editStep}
                  />
                </div>
              </motion.div>
            </AnimatePresence>
          </div>

          <footer className="shrink-0 border-t border-border bg-chrome pb-[env(safe-area-inset-bottom)]">
            <div className="mx-auto flex w-full max-w-2xl flex-col gap-3 px-5 py-4">
              {confirmingExit ? (
                <ExitConfirmation onStay={() => setConfirmingExit(false)} onLeave={route.close} />
              ) : (
                <>
                  {formError && isSummary && <FormError {...formError} />}
                  <Button
                    type="submit"
                    size="xl"
                    disabled={submitting}
                    className="w-full sm:min-w-52 sm:w-auto sm:self-end"
                  >
                    {isSummary ? (
                      <>
                        {submitting ? (
                          <Loader2 size={18} className="animate-spin" aria-hidden="true" />
                        ) : (
                          <Check size={18} strokeWidth={2.5} aria-hidden="true" />
                        )}
                        {submitting ? 'Tworzenie celu…' : 'Utwórz cel'}
                      </>
                    ) : (
                      <>
                        {nextLabel}
                        {!route.editing && <ArrowRight size={18} aria-hidden="true" />}
                      </>
                    )}
                  </Button>
                </>
              )}
            </div>
          </footer>
        </form>
      )}
    </motion.dialog>
  )
}

function FormError({ title, description }: FormErrorState) {
  return (
    <div
      role="alert"
      className="flex items-start gap-2.5 rounded-control border border-danger-border bg-surface p-3.5 text-small leading-snug text-danger"
    >
      <AlertTriangle size={20} className="shrink-0" aria-hidden="true" />
      <div className="flex flex-col gap-0.5">
        <span className="font-semibold">{title}</span>
        {description && <span>{description}</span>}
      </div>
    </div>
  )
}

function ExitConfirmation({ onStay, onLeave }: { onStay: () => void; onLeave: () => void }) {
  const ref = useRef<HTMLFieldSetElement>(null)
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>('[data-stay]')?.focus()
  }, [])
  return (
    <fieldset
      ref={ref}
      aria-labelledby="sg-exit-title"
      className="m-0 flex min-w-0 flex-col gap-3 border-none p-0 sm:flex-row sm:items-center sm:justify-between"
    >
      <p id="sg-exit-title" className="m-0 text-body">
        <span className="font-semibold">Porzucić ten cel?</span>{' '}
        <span className="text-muted">Wpisane dane przepadną.</span>
      </p>
      <div className="flex shrink-0 gap-2.5">
        <Button variant="danger" onClick={onLeave} className="flex-1">
          Porzuć
        </Button>
        <Button variant="secondary" onClick={onStay} data-stay className="flex-1">
          Zostań
        </Button>
      </div>
    </fieldset>
  )
}

function LimitScreen({ onClose }: { onClose: () => void }) {
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col items-start gap-5 px-5 pt-10 lg:pt-20">
      <IconTile size="xl">
        <Target size={32} />
      </IconTile>
      <div className="flex flex-col gap-2">
        <h2 className="m-0 text-heading font-bold lg:text-page">
          Masz już {MAX_ACTIVE_GOALS} aktywnych celów
        </h2>
        <p className="m-0 text-body leading-normal text-muted">
          Tyle można prowadzić naraz. Zakończ albo zarchiwizuj któryś, żeby dodać nowy.
        </p>
      </div>
      <Button size="xl" onClick={onClose}>
        Wróć do celów
      </Button>
    </div>
  )
}
