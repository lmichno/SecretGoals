import { useEffect, useRef, useState, type MouseEvent } from 'react'
import { Check, CheckCircle2, Loader2, Plus, RotateCcw } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { ApiError } from '../../api/client'
import type { Goal } from '../../api/goals'
import { NOTE_MAX_LENGTH, type AddProgressInput, type EntryKind } from '../../api/progress'
import type { SubmitProgressOptions, SubmitProgressResult } from '../../hooks/useGoalProgress'
import { celebrateBurst } from '../../lib/celebrate'
import { BACKFILL_HOLD_MS, SPRING, enter, exit, usePrefersReducedMotion } from '../../lib/motion'
import { formatBackfillDayPrompt, getTodayDay } from '../../utils/progressFormat'
import { AnimatedNumber, Button, Card, TextArea, cn } from '../ui'
import { CustomAmountModal } from './CustomAmountModal'

interface TodayProgressCardProps {
  goal: Goal
  submitting: boolean
  todayEntryKind: EntryKind | null
  latestThisWeekSessionId: string | null
  onSubmitProgress: (
    input: AddProgressInput,
    options?: SubmitProgressOptions
  ) => Promise<SubmitProgressResult>
  onDeleteEntry: (entryId: string) => Promise<boolean>
  onAddNewGoal: () => void
}

/**
 * Karta „Jak dziś idzie?” (US03, ADR-019): zapis postępu dla 3 typów celu,
 * uzupełnianie zapomnianych dni (do 2 dni wstecz), notatka (sc. 2) i „Pokaż notatkę kibicom”.
 */
export function TodayProgressCard({
  goal,
  submitting,
  todayEntryKind,
  latestThisWeekSessionId,
  onSubmitProgress,
  onDeleteEntry,
  onAddNewGoal,
}: TodayProgressCardProps) {
  const prefersReducedMotion = usePrefersReducedMotion()
  const [note, setNote] = useState('')
  const [shareNote, setShareNote] = useState(false)
  const [noteError, setNoteError] = useState<string | undefined>(undefined)
  const [isAmountModalOpen, setIsAmountModalOpen] = useState(false)
  const [heldDays, setHeldDays] = useState<Map<string, 'done'>>(() => new Map())

  const holdTimersRef = useRef<number[]>([])
  const isMountedRef = useRef(true)

  const isDailyStreak = goal.type === 'daily_streak'
  const isDoneToday = isDailyStreak && goal.stats.doneToday
  const [prevDoneToday, setPrevDoneToday] = useState(isDoneToday)
  const [animateDoneCheck, setAnimateDoneCheck] = useState(false)

  if (isDoneToday !== prevDoneToday) {
    setPrevDoneToday(isDoneToday)
    setAnimateDoneCheck(isDoneToday)
  }

  useEffect(() => {
    isMountedRef.current = true
    const timers = holdTimersRef.current
    return () => {
      isMountedRef.current = false
      for (const timerId of timers) {
        window.clearTimeout(timerId)
      }
      timers.length = 0
    }
  }, [])

  const resetNoteForm = () => {
    setNote('')
    setShareNote(false)
    setNoteError(undefined)
  }

  const handleSubmitWithNote = async (
    base: Omit<AddProgressInput, 'note' | 'shareNote'>,
    origin: DOMRect | null = null
  ) => {
    setNoteError(undefined)
    const trimmed = note.trim()
    if (trimmed.length > NOTE_MAX_LENGTH) {
      setNoteError(`Notatka może mieć najwyżej ${NOTE_MAX_LENGTH} znaków`)
      return
    }

    const result = await onSubmitProgress(
      {
        ...base,
        note: trimmed || null,
        shareNote: goal.isPublic && shareNote && trimmed.length > 0,
      },
      { handledFields: ['note'] }
    )

    if (result.ok) {
      if (base.kind !== 'slip' && result.response.events.length === 0) {
        celebrateBurst(origin, 'small')
      }
      resetNoteForm()
      return
    }

    if (result.error instanceof ApiError && result.error.fields?.note) {
      setNoteError(result.error.fields.note)
    }
  }

  const handleCustomAmountSubmit = async (
    input: AddProgressInput,
    options?: SubmitProgressOptions
  ): Promise<SubmitProgressResult> => {
    const result = await onSubmitProgress(input, options)
    if (result.ok && result.response.events.length === 0) {
      celebrateBurst(null, 'small')
    }
    return result
  }

  const handleBackfill = async (day: string, kind: 'done' | 'slip', origin: DOMRect | null) => {
    const result = await onSubmitProgress({ day, kind })
    if (!result.ok || !isMountedRef.current) return

    if (kind === 'done') {
      if (result.response.events.length === 0) {
        celebrateBurst(origin, 'small')
      }
      if (!prefersReducedMotion) {
        setHeldDays((prev) => {
          const next = new Map(prev)
          next.set(day, 'done')
          return next
        })
        const timerId = window.setTimeout(() => {
          holdTimersRef.current = holdTimersRef.current.filter((id) => id !== timerId)
          if (!isMountedRef.current) return
          setHeldDays((prev) => {
            if (!prev.has(day)) return prev
            const next = new Map(prev)
            next.delete(day)
            return next
          })
        }, BACKFILL_HOLD_MS)
        holdTimersRef.current.push(timerId)
      }
    }
  }

  if (goal.status === 'completed') {
    return (
      <Card aria-label="Status celu" className="gap-3 px-5 py-[18px]">
        <div className="flex items-center gap-2.5">
          <CheckCircle2 size={20} className="shrink-0 text-accent" aria-hidden="true" />
          <h2 className="m-0 font-sans text-body-lg font-semibold">Cel zakończony</h2>
        </div>
        <p className="m-0 text-small leading-[1.45] text-muted">
          Ten cel jest już zakończony. Nadal możesz przeglądać albo poprawić wpisy w historii
          poniżej.
        </p>
        <Button
          variant="secondary"
          size="md"
          icon={<Plus size={18} aria-hidden="true" />}
          onClick={onAddNewGoal}
        >
          Dodaj nowy cel
        </Button>
      </Card>
    )
  }

  const today = getTodayDay()
  const { stats } = goal
  const streakCount = stats.currentStreak ?? 0
  const weeklyTarget = goal.targetValue ?? 3
  const thisWeekCount = stats.thisWeekCount ?? 0

  // Najnowszy brakujący dzień na górze (np. najpierw „Wczoraj”, potem „Przedwczoraj”)
  const backfillDays = isDailyStreak
    ? Array.from(new Set([...stats.daysToFill, ...heldDays.keys()])).reduce<string[]>(
        (acc, day) => {
          const idx = acc.findIndex((existing) => day > existing)
          if (idx === -1) return [...acc, day]
          return [...acc.slice(0, idx), day, ...acc.slice(idx)]
        },
        []
      )
    : []

  const doneTodayLabel =
    todayEntryKind === 'slip'
      ? 'Dziś zapisano potknięcie'
      : todayEntryKind === 'done'
        ? streakCount > 0
          ? `Dzień ${streakCount} zaliczony`
          : 'Dziś zaliczone'
        : 'Dziś już zapisano'

  const notePlaceholder =
    goal.type === 'daily_streak'
      ? 'Np. poranna kawa bez papierosa, było ciężko ok. 14:00'
      : goal.type === 'amount'
        ? 'Np. odłożona premia prosto na cel'
        : 'Np. 5 km w parku, dobra pogoda'

  return (
    <Card aria-label="Aktualizacja postępu" className="gap-3 px-5 py-[18px]">
      <h2 className="m-0 font-sans text-body-lg font-semibold">Jak dziś idzie?</h2>

      <div className="flex flex-col gap-2 empty:hidden">
        <AnimatePresence initial={false}>
          {backfillDays.map((day) => {
            const isHeld = heldDays.has(day) && !stats.daysToFill.includes(day)
            return (
              <motion.div
                key={day}
                layout
                className="-m-1 overflow-hidden p-1"
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto', transition: enter('base') }}
                exit={{ opacity: 0, height: 0, transition: exit('slow') }}
              >
                <div
                  className={cn(
                    'flex flex-col gap-2.5 rounded-tile border p-3.5 transition-colors',
                    isHeld ? 'border-accent/40 bg-accent-subtle' : 'border-border bg-surface-2'
                  )}
                >
                  <p className="m-0 text-small leading-[1.4] text-text-secondary">
                    {formatBackfillDayPrompt(day, today)}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="secondary"
                      size="md"
                      disabled={submitting || isHeld}
                      className="flex-1 border-accent/40 bg-accent-subtle text-text hover:border-accent"
                      icon={
                        isHeld ? (
                          <motion.span
                            key="held-check"
                            initial={{ scale: 0 }}
                            animate={{ scale: 1 }}
                            transition={SPRING}
                            className="inline-flex"
                          >
                            <Check size={16} strokeWidth={2.5} aria-hidden="true" />
                          </motion.span>
                        ) : (
                          <Check size={16} strokeWidth={2.5} aria-hidden="true" />
                        )
                      }
                      onClick={(e: MouseEvent<HTMLButtonElement>) =>
                        void handleBackfill(day, 'done', e.currentTarget.getBoundingClientRect())
                      }
                    >
                      Tak, zaliczone
                    </Button>
                    <Button
                      variant="outline"
                      size="md"
                      disabled={submitting || isHeld}
                      icon={<RotateCcw size={15} aria-hidden="true" />}
                      onClick={() => void handleBackfill(day, 'slip', null)}
                    >
                      Potknięcie
                    </Button>
                  </div>
                </div>
              </motion.div>
            )
          })}
        </AnimatePresence>
      </div>

      {isDailyStreak && (
        <div className="flex gap-2">
          <Button
            variant={isDoneToday ? 'secondary' : 'primary'}
            disabled={submitting || isDoneToday}
            className={cn(
              'min-w-0 flex-1 whitespace-normal text-center leading-tight',
              isDoneToday &&
                todayEntryKind === 'done' &&
                'border-accent/40 bg-accent-subtle text-accent-light'
            )}
            icon={
              submitting ? (
                <Loader2 size={18} className="animate-spin" aria-hidden="true" />
              ) : isDoneToday && todayEntryKind === 'slip' ? (
                <RotateCcw size={18} aria-hidden="true" />
              ) : isDoneToday ? (
                <motion.span
                  key="done-check"
                  initial={animateDoneCheck ? { scale: 0 } : false}
                  animate={{ scale: 1 }}
                  transition={SPRING}
                  className="inline-flex"
                >
                  <Check size={18} strokeWidth={2.5} aria-hidden="true" />
                </motion.span>
              ) : (
                <Check size={18} strokeWidth={2.5} aria-hidden="true" />
              )
            }
            onClick={(e: MouseEvent<HTMLButtonElement>) =>
              void handleSubmitWithNote({ kind: 'done' }, e.currentTarget.getBoundingClientRect())
            }
          >
            {isDoneToday ? doneTodayLabel : 'Zaliczone na dziś'}
          </Button>
          <Button
            variant="outline"
            disabled={submitting || isDoneToday}
            className="shrink-0 gap-1.5 px-3.5 text-ui"
            icon={<RotateCcw size={16} aria-hidden="true" />}
            onClick={() => void handleSubmitWithNote({ kind: 'slip' }, null)}
          >
            Potknięcie
          </Button>
        </div>
      )}

      <AnimatePresence initial={false}>
        {isDoneToday && (
          <motion.p
            key="done-banner"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0, transition: enter('base') }}
            exit={{ opacity: 0, transition: exit('fast') }}
            className={
              todayEntryKind === 'slip'
                ? 'm-0 rounded-control bg-surface-2 px-3.5 py-3 text-small leading-[1.45] text-text-secondary'
                : 'm-0 rounded-control bg-accent-subtle px-3.5 py-3 text-small leading-[1.45] text-accent-light'
            }
          >
            {todayEntryKind === 'slip'
              ? 'Zapisane. Seria zacznie się od nowa jutro, a Twoja najdłuższa seria zostaje w historii celu.'
              : 'Dzień zapisany. Wróć jutro, żeby przedłużyć serię.'}
          </motion.p>
        )}
      </AnimatePresence>

      {goal.type === 'amount' && (
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            disabled={submitting}
            className="min-w-0 flex-1 px-2"
            onClick={(e: MouseEvent<HTMLButtonElement>) =>
              void handleSubmitWithNote(
                { kind: 'deposit', amount: 100 },
                e.currentTarget.getBoundingClientRect()
              )
            }
          >
            +100 zł
          </Button>
          <Button
            variant="secondary"
            disabled={submitting}
            className="min-w-0 flex-1 px-2"
            onClick={(e: MouseEvent<HTMLButtonElement>) =>
              void handleSubmitWithNote(
                { kind: 'deposit', amount: 500 },
                e.currentTarget.getBoundingClientRect()
              )
            }
          >
            +500 zł
          </Button>
          <Button
            disabled={submitting}
            className="min-w-0 flex-1 px-2"
            onClick={() => setIsAmountModalOpen(true)}
          >
            Inna kwota
          </Button>
        </div>
      )}

      {goal.type === 'weekly_count' && (
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            disabled={submitting || thisWeekCount <= 0 || !latestThisWeekSessionId}
            aria-label="Odejmij jeden"
            className="w-12 px-0 text-title"
            onClick={() => {
              if (latestThisWeekSessionId) {
                void onDeleteEntry(latestThisWeekSessionId)
              }
            }}
          >
            −
          </Button>
          <div className="flex-1 text-center font-display text-[28px] font-bold tabular-nums">
            <AnimatedNumber value={`${thisWeekCount}/${weeklyTarget}`} />
          </div>
          <Button
            disabled={submitting}
            className="px-[18px]"
            icon={
              submitting ? (
                <Loader2 size={18} className="animate-spin" aria-hidden="true" />
              ) : undefined
            }
            onClick={(e: MouseEvent<HTMLButtonElement>) =>
              void handleSubmitWithNote(
                { kind: 'session' },
                e.currentTarget.getBoundingClientRect()
              )
            }
          >
            +1
          </Button>
        </div>
      )}

      <AnimatePresence initial={false} mode="wait">
        {!isDoneToday ? (
          <motion.div
            key="note-form"
            className="-m-1 overflow-hidden p-1"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto', transition: enter('base') }}
            exit={{ opacity: 0, height: 0, transition: exit('slow') }}
          >
            <div className="flex flex-col gap-2">
              <TextArea
                label="Notatka do wpisu (opcjonalnie)"
                id="sg-progress-note"
                rows={2}
                maxLength={NOTE_MAX_LENGTH}
                placeholder={notePlaceholder}
                value={note}
                disabled={submitting}
                error={noteError}
                labelAside={
                  <span className="text-caption text-muted">
                    {note.length}/{NOTE_MAX_LENGTH}
                  </span>
                }
                onChange={(e) => {
                  setNote(e.target.value)
                  if (noteError) setNoteError(undefined)
                }}
              />

              {goal.isPublic && (
                <div className="flex flex-col gap-0.5">
                  <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-ui text-text-secondary">
                    <input
                      type="checkbox"
                      checked={shareNote}
                      disabled={submitting}
                      onChange={(e) => setShareNote(e.target.checked)}
                      className="size-5 shrink-0 cursor-pointer accent-accent"
                    />
                    <span>Pokaż notatkę kibicom</span>
                  </label>
                  <span className="text-caption leading-[1.4] text-muted">
                    {shareNote
                      ? 'Twoja notatka pojawi się jako meldunek w Społeczności pod anonimowym aliasem.'
                      : 'Bez zaznaczenia notatka jest prywatna i widoczna tylko w historii celu.'}
                  </span>
                </div>
              )}
            </div>
          </motion.div>
        ) : (
          <motion.p
            key="undo-hint"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0, transition: enter('base') }}
            exit={{ opacity: 0, transition: exit('fast') }}
            className="m-0 text-caption text-muted"
          >
            Pomyliłeś się? Możesz usunąć dzisiejszy wpis w historii poniżej.
          </motion.p>
        )}
      </AnimatePresence>

      {goal.type === 'amount' && (
        <CustomAmountModal
          isOpen={isAmountModalOpen}
          goal={goal}
          initialNote={note}
          initialShareNote={shareNote}
          submitting={submitting}
          onClose={() => setIsAmountModalOpen(false)}
          onSubmit={handleCustomAmountSubmit}
          onSuccess={resetNoteForm}
        />
      )}
    </Card>
  )
}
