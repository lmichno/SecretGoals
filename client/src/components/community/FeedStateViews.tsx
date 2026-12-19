import { AlertTriangle, Inbox, Loader2, RotateCcw } from 'lucide-react'
import type { FeedFilter } from '../../api/community'
import { getEmptyFeedCopy } from '../../utils/communityFormat'
import { Button } from '../ui'

/** Szkielet ładowania feedu Społeczności (S-spol-ladowanie / SD-spol-ladowanie). */
export function FeedLoadingSkeleton() {
  return (
    <output
      aria-live="polite"
      aria-label="Wczytywanie wpisów"
      className="flex min-h-0 flex-1 items-center justify-center lg:px-8 lg:py-8"
    >
      <div className="flex h-full w-full items-end gap-4 bg-surface px-5 pt-28 pb-7 lg:max-w-[480px] lg:rounded-sheet lg:px-8 lg:py-10">
        <div className="flex flex-1 flex-col gap-3.5">
          <div className="h-6 w-36 shrink-0 rounded-full bg-surface-2" />
          <div className="h-7 w-[85%] shrink-0 rounded-[10px] bg-surface-2" />
          <div className="h-7 w-[68%] shrink-0 rounded-[10px] bg-surface-2" />
          <div className="h-3.5 w-full shrink-0 rounded-[6px] bg-surface-2" />
          <div className="h-3.5 w-[90%] shrink-0 rounded-[6px] bg-surface-2" />
          <div className="h-3.5 w-[60%] shrink-0 rounded-[6px] bg-surface-2" />
          <div className="mt-1.5 flex items-center gap-2.5">
            <div className="size-10 shrink-0 rounded-[13px] bg-surface-2" />
            <div className="flex flex-1 flex-col gap-1.5">
              <div className="h-3.5 w-28 rounded-[6px] bg-surface-2" />
              <div className="h-3 w-40 rounded-[6px] bg-surface-2" />
            </div>
          </div>
          <span className="mt-1 flex items-center gap-2 text-small text-muted">
            <Loader2 size={16} className="animate-spin text-accent" aria-hidden="true" />
            <span>Wczytywanie wpisów…</span>
          </span>
        </div>
        <div className="flex shrink-0 flex-col gap-3.5 lg:hidden">
          <div className="size-12 rounded-tile bg-surface-2" />
          <div className="size-12 rounded-tile bg-surface-2" />
        </div>
      </div>
    </output>
  )
}

interface FeedLoadErrorProps {
  onRetry: () => void
  retrying?: boolean
}

/** Błąd wczytywania feedu Społeczności (S-spol-blad / SD-spol-blad). */
export function FeedLoadError({ onRetry, retrying = false }: FeedLoadErrorProps) {
  return (
    <div
      role="alert"
      className="flex min-h-0 flex-1 items-center justify-center px-7 pb-8 lg:px-10"
    >
      <div className="flex max-w-[420px] flex-col items-center gap-3.5 text-center">
        <div
          aria-hidden="true"
          className="flex size-14 shrink-0 items-center justify-center rounded-panel bg-danger-soft text-danger lg:size-16 lg:rounded-icon"
        >
          <AlertTriangle size={28} />
        </div>
        <h2 className="m-0 font-display text-title font-bold lg:text-[28px]">
          Nie udało się wczytać wpisów
        </h2>
        <p className="m-0 text-body leading-[1.5] text-muted">
          Sprawdź połączenie z internetem i spróbuj ponownie.
        </p>
        <div className="w-full max-w-[300px]">
          <Button
            variant="secondary"
            size="xl"
            block
            icon={<RotateCcw size={18} aria-hidden="true" />}
            disabled={retrying}
            onClick={onRetry}
          >
            Spróbuj ponownie
          </Button>
        </div>
      </div>
    </div>
  )
}

interface FeedEmptyStateProps {
  filter: FeedFilter
  onShowAll: () => void
  onGoToGoals: () => void
}

/** Stan pusty dla wybranego filtra feedu (S-spol-pusto-filtr / SD-spol-pusto-filtr). */
export function FeedEmptyState({ filter, onShowAll, onGoToGoals }: FeedEmptyStateProps) {
  const { title, description } = getEmptyFeedCopy(filter)

  return (
    <div className="flex min-h-0 flex-1 items-center justify-center px-7 pb-8 lg:px-10">
      <div className="flex max-w-[420px] flex-col items-center gap-3.5 text-center">
        <div
          aria-hidden="true"
          className="flex size-14 shrink-0 items-center justify-center rounded-panel bg-surface-2 text-text-secondary lg:size-16 lg:rounded-icon"
        >
          <Inbox size={28} />
        </div>
        <h2 className="m-0 font-display text-title font-bold lg:text-[28px]">{title}</h2>
        <p className="m-0 text-body leading-[1.5] text-muted">{description}</p>
        <div className="flex w-full max-w-[300px] flex-col gap-2">
          {filter !== 'all' ? (
            <Button variant="secondary" size="xl" block onClick={onShowAll}>
              Pokaż wszystkie wpisy
            </Button>
          ) : (
            <Button variant="primary" size="xl" block onClick={onGoToGoals}>
              Przejdź do moich celów
            </Button>
          )}
        </div>
      </div>
    </div>
  )
}
