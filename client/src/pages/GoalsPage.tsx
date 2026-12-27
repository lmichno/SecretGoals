import { useState } from 'react'
import { Plus } from 'lucide-react'
import { AnimatePresence, motion, type Variants } from 'motion/react'
import type { CreateGoalInput } from '../api/goals'
import { enter, exit } from '../lib/motion'
import { Button, Card } from '../components/ui'
import { useAuth } from '../hooks/useAuth'
import { useGoals } from '../hooks/useGoals'
import { useGoalProgress } from '../hooks/useGoalProgress'
import { useGoalWizardRoute } from '../hooks/useGoalWizardRoute'
import { MAX_ACTIVE_GOALS } from '../utils/goalWizard'
import { MobileHeader } from '../components/layout/MobileHeader'
import { GoalSwitcher } from '../components/goals/GoalSwitcher'
import { GoalCard } from '../components/goals/GoalCard'
import { TodayProgressCard } from '../components/goals/TodayProgressCard'
import { ProgressHistoryCard } from '../components/goals/ProgressHistoryCard'
import { ProgressToast } from '../components/goals/ProgressToast'
import { MilestoneCelebrationModal } from '../components/goals/MilestoneCelebrationModal'
import { DeadlineBanner } from '../components/goals/DeadlineBanner'
import { PeerCard } from '../components/goals/PeerCard'
import { EmptyGoalsState } from '../components/goals/EmptyGoalsState'
import { GoalsLoadError } from '../components/goals/GoalsLoadError'
import { AddGoalWizard } from '../components/goals/wizard/AddGoalWizard'

const goalPanelVariants: Variants = {
  enter: (dir: number) => ({ opacity: 0, x: 12 * dir }),
  center: { opacity: 1, x: 0, transition: enter('base') },
  exit: (dir: number) => ({ opacity: 0, x: -12 * dir, transition: exit('fast') }),
}

/**
 * Ekran Cele (US02 + US03, ADR-013, ADR-019): lista celów, żywe statystyki,
 * zapis/cofanie postępu, historia z notatkami, kamienie milowe i decyzja po terminie.
 */
export function GoalsPage() {
  const { user } = useAuth()
  const wizardRoute = useGoalWizardRoute()
  const [addGoalPrefill, setAddGoalPrefill] = useState<Partial<CreateGoalInput> | undefined>(
    undefined
  )

  const {
    goals,
    selectedGoal,
    selectedGoalId,
    today,
    loading,
    loadFailed,
    setSelectedGoalId,
    handleGoalCreated,
    handleGoalUpdated,
    handleGoalArchived,
    refreshGoals,
  } = useGoals()

  const {
    entries,
    nextCursor,
    historyLoading,
    historyLoadingMore,
    historyError,
    submitting,
    deletingEntryId,
    todayEntryKind,
    latestThisWeekSessionId,
    toast,
    celebration,
    submitProgress,
    deleteEntry,
    undoToastEntry,
    retryToastAction,
    showNotice,
    dismissToast,
    closeCelebration,
    loadMoreHistory,
    refreshHistory,
  } = useGoalProgress(selectedGoal, handleGoalUpdated, today)

  const currentGoalIndex = selectedGoal ? goals.findIndex((g) => g.id === selectedGoal.id) : -1
  const [goalTransition, setGoalTransition] = useState<{
    goalId: string | null
    index: number
    direction: number
  }>({ goalId: null, index: -1, direction: 1 })

  if (selectedGoal && selectedGoal.id !== goalTransition.goalId) {
    const nextDirection =
      goalTransition.index >= 0 && currentGoalIndex >= 0
        ? currentGoalIndex >= goalTransition.index
          ? 1
          : -1
        : 1
    setGoalTransition({
      goalId: selectedGoal.id,
      index: currentGoalIndex,
      direction: nextDirection,
    })
  } else if (selectedGoal && currentGoalIndex >= 0 && currentGoalIndex !== goalTransition.index) {
    setGoalTransition((prev) => ({ ...prev, index: currentGoalIndex }))
  }

  if (!user) return null

  /** Z gotowymi danymi (powtórzenie ukończonego celu) kreator otwiera się na podsumowaniu. */
  const openWizard = (prefill?: Partial<CreateGoalInput>) => {
    setAddGoalPrefill(prefill)
    wizardRoute.open({ atSummary: prefill !== undefined })
  }

  const onGoalArchived = (goalId: string) => {
    handleGoalArchived(goalId)
    showNotice('Cel został zarchiwizowany.')
  }

  const onGoalDeleted = (goalId: string) => {
    handleGoalArchived(goalId)
    showNotice('Cel został trwale usunięty.')
  }

  const showNewGoalButton = !loading && (loadFailed || goals.length > 0)

  return (
    <main className="flex min-w-0 flex-col gap-3.5 px-5 pt-[18px] pb-6 lg:gap-6 lg:px-[clamp(16px,4vw,48px)] lg:pt-8 lg:pb-12">
      <MobileHeader alias={user.alias} />

      {/* Tytuł widoczny od lg; na telefonie makieta zaczyna się od nagłówka z aliasem. */}
      <div className="sr-only lg:not-sr-only lg:flex lg:flex-wrap lg:items-center lg:justify-between lg:gap-4">
        <h1 className="m-0 font-display text-page font-bold">Twoje cele</h1>
        {showNewGoalButton && (
          <Button
            size="md"
            className="hidden px-[18px] lg:inline-flex"
            icon={<Plus size={18} aria-hidden="true" />}
            onClick={() => openWizard()}
          >
            Nowy cel
          </Button>
        )}
      </div>

      {loading ? (
        <Card className="items-center py-6 text-center" aria-busy="true">
          <p className="m-0 text-body text-muted">Ładowanie Twoich celów...</p>
        </Card>
      ) : loadFailed ? (
        <GoalsLoadError onRetry={() => void refreshGoals()} />
      ) : goals.length === 0 ? (
        <EmptyGoalsState alias={user.alias} onAddGoal={() => openWizard()} />
      ) : (
        <motion.div
          key="goals-list"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1, transition: enter('base') }}
          className="flex min-w-0 flex-col gap-3.5 lg:gap-6"
        >
          <GoalSwitcher
            goals={goals}
            selectedGoalId={selectedGoalId}
            onSelectGoal={setSelectedGoalId}
            onAddGoal={() => openWizard()}
          />

          <AnimatePresence mode="wait" initial={false} custom={goalTransition.direction}>
            {selectedGoal && (
              <motion.div
                key={selectedGoal.id}
                custom={goalTransition.direction}
                variants={goalPanelVariants}
                initial="enter"
                animate="center"
                exit="exit"
                className="flex min-w-0 flex-col gap-3.5 lg:gap-6"
              >
                <DeadlineBanner
                  goal={selectedGoal}
                  onGoalUpdated={handleGoalUpdated}
                  onGoalArchived={onGoalArchived}
                />

                <div className="grid min-w-0 grid-cols-1 items-start gap-3.5 lg:grid-cols-2 lg:gap-5">
                  <GoalCard
                    goal={selectedGoal}
                    entries={entries}
                    onGoalArchived={onGoalArchived}
                    onGoalDeleted={onGoalDeleted}
                  />
                  <div className="flex min-w-0 flex-col gap-3.5 lg:gap-5">
                    <TodayProgressCard
                      goal={selectedGoal}
                      submitting={submitting}
                      todayEntryKind={todayEntryKind}
                      latestThisWeekSessionId={latestThisWeekSessionId}
                      onSubmitProgress={submitProgress}
                      onDeleteEntry={deleteEntry}
                      onAddNewGoal={() => openWizard()}
                    />
                    <ProgressHistoryCard
                      entries={entries}
                      loading={historyLoading}
                      loadingMore={historyLoadingMore}
                      error={historyError}
                      nextCursor={nextCursor}
                      canDelete={selectedGoal.status !== 'archived'}
                      deletingEntryId={deletingEntryId}
                      submitting={submitting}
                      onDeleteEntry={deleteEntry}
                      onLoadMore={loadMoreHistory}
                      onRetry={refreshHistory}
                    />
                    <PeerCard goal={selectedGoal} />
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      )}

      <ProgressToast
        toast={toast}
        submitting={submitting}
        onUndo={undoToastEntry}
        onRetry={retryToastAction}
        onDismiss={dismissToast}
      />

      <MilestoneCelebrationModal
        celebration={celebration}
        onClose={closeCelebration}
        onStartNewGoal={(prefill) => openWizard(prefill)}
      />

      <AddGoalWizard
        route={wizardRoute}
        today={today}
        limitReached={goals.filter((g) => g.status === 'active').length >= MAX_ACTIVE_GOALS}
        initialValues={addGoalPrefill}
        onGoalCreated={handleGoalCreated}
      />
    </main>
  )
}
