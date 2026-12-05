import { useState } from 'react'
import { Plus } from 'lucide-react'
import type { CreateGoalInput } from '../api/goals'
import { Button, Card } from '../components/ui'
import { useAuth } from '../hooks/useAuth'
import { useGoals } from '../hooks/useGoals'
import { useGoalProgress } from '../hooks/useGoalProgress'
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
import { AddGoalModal } from '../components/goals/AddGoalModal'

/**
 * Ekran Cele (US02 + US03, ADR-013, ADR-019): lista celów, żywe statystyki,
 * zapis/cofanie postępu, historia z notatkami, kamienie milowe i decyzja po terminie.
 */
export function GoalsPage() {
  const { user } = useAuth()
  const [isAddModalOpen, setIsAddModalOpen] = useState(false)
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

  if (!user) return null

  const openAddModal = (prefill?: Partial<CreateGoalInput>) => {
    setAddGoalPrefill(prefill)
    setIsAddModalOpen(true)
  }

  const closeAddModal = () => {
    setIsAddModalOpen(false)
    setAddGoalPrefill(undefined)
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
            onClick={() => openAddModal()}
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
        <EmptyGoalsState alias={user.alias} onAddGoal={() => openAddModal()} />
      ) : (
        <>
          <GoalSwitcher
            goals={goals}
            selectedGoalId={selectedGoalId}
            onSelectGoal={setSelectedGoalId}
            onAddGoal={() => openAddModal()}
          />

          {selectedGoal && (
            <>
              <DeadlineBanner
                key={selectedGoal.id}
                goal={selectedGoal}
                onGoalUpdated={handleGoalUpdated}
                onGoalArchived={onGoalArchived}
              />

              <div className="grid min-w-0 grid-cols-1 items-start gap-3.5 lg:grid-cols-2 lg:gap-5">
                <GoalCard
                  key={selectedGoal.id}
                  goal={selectedGoal}
                  entries={entries}
                  onGoalArchived={onGoalArchived}
                  onGoalDeleted={onGoalDeleted}
                />
                <div className="flex min-w-0 flex-col gap-3.5 lg:gap-5">
                  <TodayProgressCard
                    key={`today-${selectedGoal.id}`}
                    goal={selectedGoal}
                    submitting={submitting}
                    todayEntryKind={todayEntryKind}
                    latestThisWeekSessionId={latestThisWeekSessionId}
                    onSubmitProgress={submitProgress}
                    onDeleteEntry={deleteEntry}
                    onAddNewGoal={() => openAddModal()}
                  />
                  <ProgressHistoryCard
                    key={`history-${selectedGoal.id}`}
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
            </>
          )}
        </>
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
        onStartNewGoal={(prefill) => openAddModal(prefill)}
      />

      <AddGoalModal
        isOpen={isAddModalOpen}
        initialValues={addGoalPrefill}
        onClose={closeAddModal}
        onGoalCreated={handleGoalCreated}
      />
    </main>
  )
}
