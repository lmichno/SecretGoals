import { Plus } from 'lucide-react'
import { AnimatePresence, LayoutGroup, motion } from 'motion/react'
import { GoalPill } from '../ui'
import type { Goal } from '../../api/goals'
import { enter, exit } from '../../lib/motion'
import { pluralDays } from '../../utils/progressFormat'

interface GoalSwitcherProps {
  goals: Goal[]
  selectedGoalId: string | null
  onSelectGoal: (id: string) => void
  onAddGoal: () => void
}

function getGoalBadge(goal: Goal): string {
  if (goal.status === 'completed' && goal.type !== 'amount') {
    return 'Zakończony'
  }
  if (goal.type === 'daily_streak') {
    return pluralDays(goal.stats.currentStreak ?? 0)
  }
  if (goal.type === 'amount') {
    return `${goal.stats.percent ?? 0}%`
  }
  return `${goal.stats.thisWeekCount ?? 0}/${goal.targetValue ?? 3}`
}

/**
 * Przełącznik celów zgodny z prototypem v2 (Main.dc.html / DesktopGoals.dc.html).
 * Mobile: poziomy scroll z przyciskiem „+” na końcu.
 * Desktop: zawijane pigułki (flex-wrap) bez zbędnych strzałek.
 */
export function GoalSwitcher({
  goals,
  selectedGoalId,
  onSelectGoal,
  onAddGoal,
}: GoalSwitcherProps) {
  if (goals.length === 0) return null

  return (
    <nav
      aria-label="Twoje cele"
      className="scrollbar-none flex min-w-0 items-center gap-2 overflow-x-auto py-0.5 lg:flex-wrap lg:overflow-visible"
    >
      <LayoutGroup id="goal-switcher">
        <AnimatePresence initial={false}>
          {goals.map((g) => (
            <motion.div
              key={g.id}
              layout
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1, transition: enter('base') }}
              exit={{ opacity: 0, scale: 0.95, transition: exit('fast') }}
              className="max-w-full shrink-0"
            >
              <GoalPill
                selected={g.id === selectedGoalId}
                badge={getGoalBadge(g)}
                onClick={() => onSelectGoal(g.id)}
                title={g.title}
              >
                <span className="block max-w-[140px] truncate lg:max-w-[200px]">{g.title}</span>
              </GoalPill>
            </motion.div>
          ))}
        </AnimatePresence>
      </LayoutGroup>

      {/* „+” na końcu przewijanego paska (mobile); na desktopie jest „Nowy cel” przy tytule */}
      <button
        type="button"
        aria-label="Dodaj nowy cel"
        onClick={onAddGoal}
        className="flex size-11 shrink-0 items-center justify-center rounded-control border border-dashed border-border-strong bg-transparent text-muted hover:border-accent hover:text-accent focus-visible:outline-2 focus-visible:outline-accent cursor-pointer transition lg:hidden"
      >
        <Plus size={18} aria-hidden="true" />
      </button>
    </nav>
  )
}
