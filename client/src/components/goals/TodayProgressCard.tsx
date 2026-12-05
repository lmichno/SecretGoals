import { useState } from 'react'
import { Check, CheckCircle2, Loader2, Plus, RotateCcw } from 'lucide-react'
import { ApiError } from '../../api/client'
import type { Goal } from '../../api/goals'
import { NOTE_MAX_LENGTH, type AddProgressInput, type EntryKind } from '../../api/progress'
import type { SubmitProgressOptions, SubmitProgressResult } from '../../hooks/useGoalProgress'
import { formatBackfillDayPrompt, getTodayDay } from '../../utils/progressFormat'
import { Button, Card, TextArea } from '../ui'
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
  const [note, setNote] = useState('')
  const [shareNote, setShareNote] = useState(false)
  const [noteError, setNoteError] = useState<string | undefined>(undefined)
  const [isAmountModalOpen, setIsAmountModalOpen] = useState(false)

  const resetNoteForm = () => {
    setNote('')
    setShareNote(false)
    setNoteError(undefined)
  }

  const handleSubmitWithNote = async (base: Omit<AddProgressInput, 'note' | 'shareNote'>) => {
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
      resetNoteForm()
      return
    }

    if (result.error instanceof ApiError && result.error.fields?.note) {
      setNoteError(result.error.fields.note)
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
  const isDailyStreak = goal.type === 'daily_streak'
  const isDoneToday = isDailyStreak && stats.doneToday
  const streakCount = stats.currentStreak ?? 0
  const weeklyTarget = goal.targetValue ?? 3
  const thisWeekCount = stats.thisWeekCount ?? 0

  // Najnowszy brakujący dzień na górze (np. najpierw „Wczoraj”, potem „Przedwczoraj”)
  const backfillDays = isDailyStreak
    ? Array.from(
        { length: stats.daysToFill.length },
        (_, i) => stats.daysToFill[stats.daysToFill.length - 1 - i]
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

      {backfillDays.length > 0 && (
        <div className="flex flex-col gap-2">
          {backfillDays.map((day) => (
            <div
              key={day}
              className="flex flex-col gap-2.5 rounded-tile border border-border bg-surface-2 p-3.5"
            >
              <p className="m-0 text-small leading-[1.4] text-text-secondary">
                {formatBackfillDayPrompt(day, today)}
              </p>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="secondary"
                  size="md"
                  disabled={submitting}
                  className="flex-1 border-accent/40 bg-accent-subtle text-text hover:border-accent"
                  icon={<Check size={16} strokeWidth={2.5} aria-hidden="true" />}
                  onClick={() => void onSubmitProgress({ day, kind: 'done' })}
                >
                  Tak, zaliczone
                </Button>
                <Button
                  variant="outline"
                  size="md"
                  disabled={submitting}
                  icon={<RotateCcw size={15} aria-hidden="true" />}
                  onClick={() => void onSubmitProgress({ day, kind: 'slip' })}
                >
                  Potknięcie
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      {isDailyStreak && (
        <div className="flex gap-2">
          <Button
            variant={isDoneToday ? 'secondary' : 'primary'}
            disabled={submitting || isDoneToday}
            className="min-w-0 flex-1 whitespace-normal text-center leading-tight"
            icon={
              submitting ? (
                <Loader2 size={18} className="animate-spin" aria-hidden="true" />
              ) : todayEntryKind === 'slip' ? (
                <RotateCcw size={18} aria-hidden="true" />
              ) : (
                <Check size={18} strokeWidth={2.5} aria-hidden="true" />
              )
            }
            onClick={() => void handleSubmitWithNote({ kind: 'done' })}
          >
            {isDoneToday ? doneTodayLabel : 'Zaliczone na dziś'}
          </Button>
          <Button
            variant="outline"
            disabled={submitting || isDoneToday}
            className="shrink-0 gap-1.5 px-3.5 text-ui"
            icon={<RotateCcw size={16} aria-hidden="true" />}
            onClick={() => void handleSubmitWithNote({ kind: 'slip' })}
          >
            Potknięcie
          </Button>
        </div>
      )}

      {isDoneToday && (
        <p
          className={
            todayEntryKind === 'slip'
              ? 'm-0 rounded-control bg-surface-2 px-3.5 py-3 text-small leading-[1.45] text-text-secondary'
              : 'm-0 rounded-control bg-accent-subtle px-3.5 py-3 text-small leading-[1.45] text-accent-light'
          }
        >
          {todayEntryKind === 'slip'
            ? 'Zapisane. Seria zacznie się od nowa jutro, a Twoja najdłuższa seria zostaje w historii celu.'
            : 'Dzień zapisany. Wróć jutro, żeby przedłużyć serię.'}
        </p>
      )}

      {goal.type === 'amount' && (
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            disabled={submitting}
            className="min-w-0 flex-1 px-2"
            onClick={() => void handleSubmitWithNote({ kind: 'deposit', amount: 100 })}
          >
            +100 zł
          </Button>
          <Button
            variant="secondary"
            disabled={submitting}
            className="min-w-0 flex-1 px-2"
            onClick={() => void handleSubmitWithNote({ kind: 'deposit', amount: 500 })}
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
            {thisWeekCount}/{weeklyTarget}
          </div>
          <Button
            disabled={submitting}
            className="px-[18px]"
            icon={
              submitting ? (
                <Loader2 size={18} className="animate-spin" aria-hidden="true" />
              ) : undefined
            }
            onClick={() => void handleSubmitWithNote({ kind: 'session' })}
          >
            +1
          </Button>
        </div>
      )}

      {!isDoneToday ? (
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
      ) : (
        <p className="m-0 text-caption text-muted">
          Pomyliłeś się? Możesz usunąć dzisiejszy wpis w historii poniżej.
        </p>
      )}

      {goal.type === 'amount' && isAmountModalOpen && (
        <CustomAmountModal
          goal={goal}
          initialNote={note}
          initialShareNote={shareNote}
          submitting={submitting}
          onClose={() => setIsAmountModalOpen(false)}
          onSubmit={onSubmitProgress}
          onSuccess={resetNoteForm}
        />
      )}
    </Card>
  )
}
