import { useMemo, useState, type FormEvent } from 'react'
import { Archive, Calendar, Check, Loader2 } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { ApiError } from '../../api/client'
import { apiUpdateGoal, type Goal } from '../../api/goals'
import { enter, exit } from '../../lib/motion'
import { formatTargetDate, getTodayDay } from '../../utils/progressFormat'
import { Button, Card, Overline, TextField } from '../ui'

interface DeadlineBannerProps {
  goal: Goal
  onGoalUpdated: (goal: Goal) => void
  onGoalArchived: (goalId: string) => void
}

type BannerMode = 'idle' | 'extend' | 'confirm-archive'

const MAX_TARGET_YEARS = 5
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/

function getMaxDateString(today: string): string {
  const year = Number(today.slice(0, 4)) + MAX_TARGET_YEARS
  return `${year}${today.slice(4)}`
}

/**
 * Spokojne pytanie po minięciu terminu celu (US03, ADR-019).
 * Bez czerwonego „Nie udało się” — użytkownik wybiera: przedłużyć termin, zakończyć albo zarchiwizować.
 */
export function DeadlineBanner({ goal, onGoalUpdated, onGoalArchived }: DeadlineBannerProps) {
  const [mode, setMode] = useState<BannerMode>('idle')
  const [newDate, setNewDate] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [dateError, setDateError] = useState<string | undefined>(undefined)
  const [bannerError, setBannerError] = useState<string | null>(null)

  const todayStr = useMemo(() => getTodayDay(), [])
  const maxDateStr = useMemo(() => getMaxDateString(todayStr), [todayStr])
  const showBanner = Boolean(goal.stats.deadlinePassed && goal.status === 'active')

  const deadlineLabel = goal.targetDate ? formatTargetDate(goal.targetDate) : ''

  const runUpdate = async (
    payload: { targetDate?: string | null; status?: 'completed' | 'archived' },
    isArchive = false
  ) => {
    setBannerError(null)
    setDateError(undefined)
    setSubmitting(true)
    try {
      const updated = await apiUpdateGoal(goal.id, payload)
      if (isArchive) {
        onGoalArchived(goal.id)
      } else {
        onGoalUpdated(updated)
        setMode('idle')
      }
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        if (err.fields?.targetDate) {
          setDateError(err.fields.targetDate)
        } else {
          setBannerError(err.message)
        }
      } else {
        setBannerError('Nie udało się zapisać zmiany. Spróbuj ponownie.')
      }
    } finally {
      setSubmitting(false)
    }
  }

  const handleSaveNewDate = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setDateError(undefined)
    setBannerError(null)

    if (!newDate) {
      setDateError('Wybierz nową datę albo usuń termin')
      return
    }
    if (!DATE_REGEX.test(newDate)) {
      setDateError('Podaj poprawną datę')
      return
    }
    if (newDate < todayStr) {
      setDateError('Termin nie może być w przeszłości')
      return
    }
    if (newDate > maxDateStr) {
      setDateError('Termin może być najpóźniej za 5 lat')
      return
    }

    void runUpdate({ targetDate: newDate })
  }

  return (
    <AnimatePresence>
      {showBanner && (
        <motion.div
          key={`deadline-${goal.id}`}
          layout
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0, transition: enter('base') }}
          exit={{ opacity: 0, y: -8, transition: exit('fast') }}
        >
          <Card
            aria-label="Decyzja po terminie celu"
            className="gap-3.5 border-border-strong px-5 py-[18px]"
          >
            <div className="flex flex-col gap-1">
              <Overline>Termin celu</Overline>
              <p className="m-0 text-body leading-[1.45] text-text">
                Minął zaplanowany termin{deadlineLabel ? ` (${deadlineLabel})` : ''}. Co chcesz
                teraz zrobić?
              </p>
              <p className="m-0 text-small leading-[1.45] text-muted">
                Możesz spokojnie przedłużyć termin, uznać cel za zakończony albo zarchiwizować go na
                później.
              </p>
            </div>

            {bannerError && (
              <p
                role="alert"
                className="m-0 rounded-control border border-danger-border bg-danger-soft px-3 py-2 text-small text-danger"
              >
                {bannerError}
              </p>
            )}

            {mode === 'idle' && (
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="secondary"
                  size="md"
                  disabled={submitting}
                  icon={<Calendar size={16} aria-hidden="true" />}
                  onClick={() => {
                    setBannerError(null)
                    setDateError(undefined)
                    setMode('extend')
                  }}
                >
                  Przedłuż termin
                </Button>
                <Button
                  variant="outline"
                  size="md"
                  disabled={submitting}
                  icon={
                    submitting ? (
                      <Loader2 size={16} className="animate-spin" aria-hidden="true" />
                    ) : (
                      <Check size={16} aria-hidden="true" />
                    )
                  }
                  onClick={() => void runUpdate({ status: 'completed' })}
                >
                  Zakończ cel
                </Button>
                <Button
                  variant="ghost"
                  size="md"
                  disabled={submitting}
                  icon={<Archive size={16} aria-hidden="true" />}
                  onClick={() => {
                    setBannerError(null)
                    setMode('confirm-archive')
                  }}
                >
                  Zarchiwizuj
                </Button>
              </div>
            )}

            {mode === 'extend' && (
              <form onSubmit={handleSaveNewDate} noValidate className="flex flex-col gap-3">
                <TextField
                  label="Nowy termin"
                  id="sg-extend-deadline"
                  type="date"
                  min={todayStr}
                  max={maxDateStr}
                  value={newDate}
                  disabled={submitting}
                  error={dateError}
                  onChange={(e) => {
                    setNewDate(e.target.value)
                    if (dateError) setDateError(undefined)
                  }}
                />
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="submit"
                    variant="primary"
                    size="md"
                    disabled={submitting}
                    icon={
                      submitting ? (
                        <Loader2 size={16} className="animate-spin" aria-hidden="true" />
                      ) : (
                        <Check size={16} strokeWidth={2.5} aria-hidden="true" />
                      )
                    }
                  >
                    Zapisz termin
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="md"
                    disabled={submitting}
                    onClick={() => void runUpdate({ targetDate: null })}
                  >
                    Usuń termin
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="md"
                    disabled={submitting}
                    onClick={() => setMode('idle')}
                  >
                    Anuluj
                  </Button>
                </div>
              </form>
            )}

            {mode === 'confirm-archive' && (
              <div className="flex flex-col gap-3 rounded-tile bg-surface-2 p-3.5">
                <p className="m-0 text-small leading-[1.45] text-text-secondary">
                  Zarchiwizowany cel zniknie z listy Twoich celów i zwolni miejsce na nowy cel.
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="secondary"
                    size="md"
                    disabled={submitting}
                    icon={
                      submitting ? (
                        <Loader2 size={16} className="animate-spin" aria-hidden="true" />
                      ) : (
                        <Archive size={16} aria-hidden="true" />
                      )
                    }
                    onClick={() => void runUpdate({ status: 'archived' }, true)}
                  >
                    Tak, zarchiwizuj
                  </Button>
                  <Button
                    variant="outline"
                    size="md"
                    disabled={submitting}
                    onClick={() => setMode('idle')}
                  >
                    Anuluj
                  </Button>
                </div>
              </div>
            )}
          </Card>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
