import { useState } from 'react'
import {
  Archive,
  CalendarCheck,
  Check,
  Flame,
  Loader2,
  PiggyBank,
  RotateCcw,
  Trash2,
  type LucideIcon,
} from 'lucide-react'
import {
  AnimatedNumber,
  Badge,
  Button,
  Card,
  IconTile,
  Overline,
  ProgressBar,
  StatTile,
  cn,
} from '../ui'
import { ApiError } from '../../api/client'
import {
  CATEGORY_LABELS,
  TYPE_LABELS,
  apiDeleteGoal,
  apiUpdateGoal,
  type Goal,
} from '../../api/goals'
import type { ProgressEntry } from '../../api/progress'
import {
  addDaysToDay,
  daysWord,
  formatPln,
  formatTargetDate,
  getCurrentWeekDays,
  getTodayDay,
  pluralDays,
  pluralWeeks,
  supportersLabel,
  weeksWord,
} from '../../utils/progressFormat'

interface GoalCardProps {
  goal: Goal
  entries: ProgressEntry[]
  onGoalArchived: (goalId: string) => void
  onGoalDeleted: (goalId: string) => void
}

interface StatItem {
  value: string
  label: string
  tone?: 'neutral' | 'support'
}

interface CardContent {
  icon: LucideIcon
  big: string
  bigLabel: string
  backfillNote: string | null
  progressValue: number
  progressLabel: string
  defaultHint: string | null
  stats: StatItem[]
}

const WEEK_LABELS = ['Pn', 'Wt', 'Śr', 'Cz', 'Pt', 'So', 'Nd'] as const

const PRIVATE_HINT = 'Cel prywatny: widoczny tylko dla Ciebie.'

function buildBackfillNote(daysToFill: string[], today: string): string | null {
  if (daysToFill.length === 0) return null
  const yesterday = addDaysToDay(today, -1)
  if (daysToFill.length === 1 && daysToFill[0] === yesterday) {
    return 'uzupełnij wczoraj'
  }
  return daysToFill.length === 1
    ? '1 dzień do uzupełnienia'
    : `${daysToFill.length} dni do uzupełnienia`
}

function buildContent(goal: Goal, entries: ProgressEntry[], today: string): CardContent {
  const { stats } = goal
  const isCompleted = goal.status === 'completed'
  const supportTile: StatItem[] = goal.isPublic
    ? [
        {
          value: String(stats.supporters),
          label: supportersLabel(stats.supporters),
          tone: 'support',
        },
      ]
    : []

  switch (goal.type) {
    case 'daily_streak': {
      const current = stats.currentStreak ?? 0
      const longest = stats.longestStreak ?? 0
      const weekDays = new Set(getCurrentWeekDays(today))
      const doneInWeek = new Set(
        entries.filter((e) => e.kind === 'done' && weekDays.has(e.day)).map((e) => e.day)
      ).size

      const next = stats.nextMilestone
      const progressValue = isCompleted
        ? 100
        : next
          ? Math.min(100, Math.round((current / next.at) * 100))
          : 100
      const progressLabel = isCompleted
        ? 'Cel zakończony'
        : next
          ? `${current} / ${next.at} dni do kamienia milowego`
          : 'Wszystkie progi serii osiągnięte'

      const defaultHint = isCompleted
        ? 'Historia wszystkich dni zostaje na Twoim koncie.'
        : next
          ? `Po ${pluralDays(next.at)} w społeczności pojawi się automatyczny post z Twoim kamieniem milowym.`
          : 'Utrzymujesz świetną serię — wszystkie progi zostały zdobyte.'

      return {
        icon: Flame,
        big: String(current),
        bigLabel: `${daysWord(current)} z rzędu`,
        backfillNote: buildBackfillNote(stats.daysToFill, today),
        progressValue,
        progressLabel,
        defaultHint,
        stats: [
          { value: String(longest), label: 'najdłuższa seria' },
          { value: `${doneInWeek}/7`, label: 'dni w tym tygodniu' },
          ...supportTile,
        ],
      }
    }

    case 'amount': {
      const target = goal.targetValue ?? 0
      const total = stats.total ?? 0
      const percent = stats.percent ?? 0
      const remaining = Math.max(0, Math.round((target - total) * 100) / 100)
      const surplus = Math.max(0, Math.round((total - target) * 100) / 100)

      const next = stats.nextMilestone
      const progressLabel = isCompleted
        ? `Cel osiągnięty (${percent}%)`
        : next && next.key !== 'completed'
          ? `Kamień milowy przy ${formatPln(next.at)}`
          : `Do celu: ${formatPln(target)}`

      const defaultHint = isCompleted
        ? 'Cel kwotowy został zrealizowany.'
        : 'Zapisuj wpłaty, aby zbliżać się do kwoty docelowej.'

      return {
        icon: PiggyBank,
        big: formatPln(total),
        bigLabel: `z ${formatPln(target)}`,
        backfillNote: null,
        progressValue: Math.min(100, percent),
        progressLabel,
        defaultHint,
        stats: [
          surplus > 0
            ? { value: `+${formatPln(surplus)}`, label: 'ponad cel' }
            : { value: formatPln(remaining), label: 'zostało do celu' },
          { value: `${percent}%`, label: 'realizacji' },
          ...supportTile,
        ],
      }
    }

    case 'weekly_count': {
      const target = goal.targetValue ?? 3
      const count = stats.thisWeekCount ?? 0
      const currentStreak = stats.currentStreak ?? 0
      const longestStreak = stats.longestStreak ?? 0
      const progressValue = isCompleted ? 100 : Math.min(100, Math.round((count / target) * 100))
      const next = stats.nextMilestone

      const defaultHint = isCompleted
        ? 'Cel został zakończony.'
        : next
          ? `Następny kamień milowy: ${pluralWeeks(next.at)} z rzędu z celem.`
          : 'Nowy tydzień startuje w poniedziałek.'

      return {
        icon: CalendarCheck,
        big: `${count}/${target}`,
        bigLabel: 'w tym tygodniu',
        backfillNote: null,
        progressValue,
        progressLabel: isCompleted ? 'Cel zakończony' : 'Tydzień kończy się w niedzielę',
        defaultHint,
        stats: [
          { value: String(currentStreak), label: `${weeksWord(currentStreak)} z rzędu` },
          { value: String(longestStreak), label: 'najdłuższa seria' },
          ...supportTile,
        ],
      }
    }
  }
}

type DayCellState = 'done' | 'slip' | 'today' | 'future' | 'miss'

function WeekStrip({ entries, today }: { entries: ProgressEntry[]; today: string }) {
  const days = getCurrentWeekDays(today)
  const kindByDay = new Map<string, ProgressEntry['kind']>()
  for (const entry of entries) {
    if (!kindByDay.has(entry.day)) {
      kindByDay.set(entry.day, entry.kind)
    }
  }

  return (
    <div aria-label="Bieżący tydzień" className="flex justify-between gap-1">
      {days.map((day, idx) => {
        const label = WEEK_LABELS[idx]
        const kind = kindByDay.get(day)
        let state: DayCellState
        if (kind === 'done') state = 'done'
        else if (kind === 'slip') state = 'slip'
        else if (day === today) state = 'today'
        else if (day > today) state = 'future'
        else state = 'miss'

        const statusText: Record<DayCellState, string> = {
          done: 'zaliczone',
          slip: 'potknięcie',
          today: 'dziś, brak wpisu',
          future: 'nadchodzący dzień',
          miss: 'brak wpisu',
        }

        return (
          <div
            key={day}
            title={`${label}: ${statusText[state]}`}
            className="flex flex-1 flex-col items-center gap-1.5"
          >
            <div
              aria-hidden="true"
              className={cn(
                'flex size-8 items-center justify-center rounded-[10px]',
                state === 'done' && 'bg-accent text-accent-ink',
                state === 'slip' && 'border border-danger-border bg-danger-soft text-danger',
                state === 'today' && 'border-2 border-accent bg-transparent',
                state === 'future' && 'border border-dashed border-border-strong bg-surface',
                state === 'miss' && 'border border-border-strong bg-surface-2'
              )}
            >
              {state === 'done' && <Check size={14} strokeWidth={3} />}
              {state === 'slip' && <RotateCcw size={13} strokeWidth={2.5} />}
            </div>
            <span className="text-tiny text-muted" aria-hidden="true">
              {label}
            </span>
            <span className="sr-only">
              {label}: {statusText[state]}
            </span>
          </div>
        )
      })}
    </div>
  )
}

type ManageAction = 'idle' | 'confirm-archive' | 'confirm-delete'

/** Główna karta celu (Main.dc.html / DesktopGoals.dc.html, z żywymi statystykami US03). */
export function GoalCard({ goal, entries, onGoalArchived, onGoalDeleted }: GoalCardProps) {
  const [manageMode, setManageMode] = useState<ManageAction>('idle')
  const [managing, setManaging] = useState(false)
  const [manageError, setManageError] = useState<string | null>(null)

  const today = getTodayDay()
  const content = buildContent(goal, entries, today)
  const Icon = content.icon

  const hint =
    goal.targetDate && !goal.stats.deadlinePassed
      ? `Termin: ${formatTargetDate(goal.targetDate)}.`
      : goal.isPublic || goal.status === 'completed'
        ? content.defaultHint
        : PRIVATE_HINT

  const handleConfirmArchive = async () => {
    setManageError(null)
    setManaging(true)
    try {
      await apiUpdateGoal(goal.id, { status: 'archived' })
      onGoalArchived(goal.id)
    } catch (err: unknown) {
      setManageError(
        err instanceof ApiError && err.message
          ? err.message
          : 'Nie udało się zarchiwizować celu. Spróbuj ponownie.'
      )
    } finally {
      setManaging(false)
    }
  }

  const handleConfirmDelete = async () => {
    setManageError(null)
    setManaging(true)
    try {
      await apiDeleteGoal(goal.id)
      onGoalDeleted(goal.id)
    } catch (err: unknown) {
      setManageError(
        err instanceof ApiError && err.message
          ? err.message
          : 'Nie udało się usunąć celu. Spróbuj ponownie.'
      )
    } finally {
      setManaging(false)
    }
  }

  return (
    <Card aria-label="Wybrany cel" className="gap-4">
      <div className="flex min-w-0 items-start justify-between gap-3">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <Overline>
            {CATEGORY_LABELS[goal.category]} · {TYPE_LABELS[goal.type]}
          </Overline>
          <h2 className="m-0 font-display text-heading font-bold break-words [overflow-wrap:anywhere] lg:text-heading-lg">
            {goal.title}
          </h2>
          {goal.description && (
            <p className="m-0 text-small leading-[1.45] break-words [overflow-wrap:anywhere] text-muted">
              {goal.description}
            </p>
          )}
        </div>
        <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
          {goal.status === 'completed' && (
            <Badge tone="accent-soft" className="px-2.5 py-1.5">
              Ukończony
            </Badge>
          )}
          <Badge className="px-2.5 py-1.5">{goal.isPublic ? 'Publiczny' : 'Prywatny'}</Badge>
        </div>
      </div>

      <div className="flex min-w-0 items-center gap-3.5">
        <IconTile size="xl">
          <Icon size={30} />
        </IconTile>
        <div className="flex min-w-0 flex-1 flex-col">
          <AnimatedNumber
            value={content.big}
            className={cn(
              'origin-left self-start font-display font-extrabold break-words tabular-nums',
              content.big.length > 8
                ? 'text-[clamp(26px,7.5vw,44px)] leading-[1.02] lg:text-[clamp(32px,3.2vw,52px)]'
                : 'text-stat lg:text-stat-lg'
            )}
          />
          <span className="mt-1 text-ui break-words text-muted">
            {content.bigLabel}
            {content.backfillNote && (
              <span className="text-accent-light"> · {content.backfillNote}</span>
            )}
          </span>
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <ProgressBar value={content.progressValue} label={content.progressLabel} />
        {hint && <span className="text-caption leading-[1.4] text-muted">{hint}</span>}
      </div>

      <div
        className={cn(
          'grid min-w-0 gap-2',
          content.stats.length === 3 ? 'grid-cols-3' : 'grid-cols-2'
        )}
      >
        {content.stats.map((stat) => (
          <StatTile key={stat.label} value={stat.value} label={stat.label} tone={stat.tone} />
        ))}
      </div>

      {goal.type === 'daily_streak' && <WeekStrip entries={entries} today={today} />}

      {goal.status !== 'archived' && (
        <div className="flex flex-col gap-3 border-t border-border pt-3">
          {manageError && (
            <p
              role="alert"
              className="m-0 rounded-control border border-danger-border bg-danger-soft px-3 py-2 text-small text-danger"
            >
              {manageError}
            </p>
          )}

          {manageMode === 'idle' && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Button
                variant="ghost"
                size="md"
                className="px-2.5 text-small"
                icon={<Archive size={16} aria-hidden="true" />}
                onClick={() => {
                  setManageError(null)
                  setManageMode('confirm-archive')
                }}
              >
                Zarchiwizuj cel
              </Button>
              <Button
                variant="ghost"
                size="md"
                className="px-2.5 text-small text-muted hover:text-danger"
                icon={<Trash2 size={16} aria-hidden="true" />}
                onClick={() => {
                  setManageError(null)
                  setManageMode('confirm-delete')
                }}
              >
                Usuń cel
              </Button>
            </div>
          )}

          {manageMode === 'confirm-archive' && (
            <div className="flex flex-col gap-3 rounded-tile bg-surface-2 p-3.5">
              <p className="m-0 text-small leading-[1.45] text-text-secondary">
                {goal.status === 'active'
                  ? 'Zarchiwizowany cel zniknie z listy Twoich celów i zwolni miejsce w limicie aktywnych celów.'
                  : 'Zarchiwizowany cel zniknie z listy Twoich celów.'}
              </p>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="secondary"
                  size="md"
                  disabled={managing}
                  icon={
                    managing ? (
                      <Loader2 size={16} className="animate-spin" aria-hidden="true" />
                    ) : (
                      <Archive size={16} aria-hidden="true" />
                    )
                  }
                  onClick={() => void handleConfirmArchive()}
                >
                  {managing ? 'Archiwizowanie…' : 'Tak, zarchiwizuj'}
                </Button>
                <Button
                  variant="outline"
                  size="md"
                  disabled={managing}
                  onClick={() => {
                    setManageError(null)
                    setManageMode('idle')
                  }}
                >
                  Anuluj
                </Button>
              </div>
            </div>
          )}

          {manageMode === 'confirm-delete' && (
            <div className="flex flex-col gap-3 rounded-tile border border-danger-border bg-danger-soft p-3.5">
              <p className="m-0 text-small leading-[1.45] text-text">
                Usunięcie celu jest trwałe. Znikną także wszystkie wpisy postępu i powiązane posty w
                Społeczności.
              </p>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="danger"
                  size="md"
                  disabled={managing}
                  icon={
                    managing ? (
                      <Loader2 size={16} className="animate-spin" aria-hidden="true" />
                    ) : (
                      <Trash2 size={16} aria-hidden="true" />
                    )
                  }
                  onClick={() => void handleConfirmDelete()}
                >
                  {managing ? 'Usuwanie…' : 'Usuń na stałe'}
                </Button>
                <Button
                  variant="outline"
                  size="md"
                  disabled={managing}
                  onClick={() => {
                    setManageError(null)
                    setManageMode('idle')
                  }}
                >
                  Anuluj
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </Card>
  )
}
