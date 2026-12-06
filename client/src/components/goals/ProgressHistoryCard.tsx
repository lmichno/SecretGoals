import { useState } from 'react'
import { AlertTriangle, Check, Loader2, PiggyBank, RotateCcw, Trash2 } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import type { EntryKind, ProgressEntry } from '../../api/progress'
import { enter, exit } from '../../lib/motion'
import {
  formatDayLabel,
  formatEntrySummary,
  getTodayDay,
  pluralEntries,
} from '../../utils/progressFormat'
import { Badge, Button, Card, IconButton, cn } from '../ui'

interface ProgressHistoryCardProps {
  entries: ProgressEntry[]
  loading: boolean
  loadingMore: boolean
  error: string | null
  nextCursor: string | null
  canDelete: boolean
  deletingEntryId: string | null
  submitting: boolean
  onDeleteEntry: (entryId: string) => Promise<boolean>
  onLoadMore: () => Promise<void>
  onRetry: () => Promise<void>
}

function EntryIcon({ kind }: { kind: EntryKind }) {
  const isSlip = kind === 'slip'
  return (
    <span
      aria-hidden="true"
      className={cn(
        'mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-[10px]',
        isSlip ? 'bg-danger-soft text-danger' : 'bg-accent-soft text-accent'
      )}
    >
      {kind === 'slip' ? (
        <RotateCcw size={15} strokeWidth={2.2} />
      ) : kind === 'deposit' ? (
        <PiggyBank size={16} strokeWidth={2} />
      ) : (
        <Check size={16} strokeWidth={2.5} />
      )}
    </span>
  )
}

/**
 * Historia wpisów i notatek wybranego celu (US03 sc. 2 + usuwanie pomyłek z historii).
 */
export function ProgressHistoryCard({
  entries,
  loading,
  loadingMore,
  error,
  nextCursor,
  canDelete,
  deletingEntryId,
  submitting,
  onDeleteEntry,
  onLoadMore,
  onRetry,
}: ProgressHistoryCardProps) {
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)
  const [prevLength, setPrevLength] = useState(entries.length)
  const [batchStart, setBatchStart] = useState(entries.length)
  const today = getTodayDay()

  if (entries.length !== prevLength) {
    const added = entries.length - prevLength
    setBatchStart(added > 1 ? prevLength : entries.length)
    setPrevLength(entries.length)
  }

  const handleConfirmDelete = async (entryId: string) => {
    const deleted = await onDeleteEntry(entryId)
    if (deleted) {
      setConfirmDeleteId((current) => (current === entryId ? null : current))
    }
  }

  return (
    <Card aria-label="Historia postępów" className="gap-3.5 px-5 py-[18px]">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="m-0 font-sans text-body-lg font-semibold">Historia wpisów</h2>
        {!loading && !error && entries.length > 0 && (
          <span className="text-caption text-muted">
            {nextCursor ? `${entries.length}+ wpisów` : pluralEntries(entries.length)}
          </span>
        )}
      </div>

      {loading ? (
        <p className="m-0 py-3 text-small text-muted" aria-busy="true">
          Ładowanie historii wpisów…
        </p>
      ) : error ? (
        <div
          role="alert"
          className="flex flex-col items-start gap-2.5 rounded-tile border border-danger-border bg-danger-soft p-3.5"
        >
          <div className="flex items-center gap-2 text-small text-danger">
            <AlertTriangle size={18} className="shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
          <Button variant="secondary" size="sm" onClick={() => void onRetry()}>
            Ponów
          </Button>
        </div>
      ) : (
        <AnimatePresence mode="wait" initial={false}>
          {entries.length === 0 ? (
            <motion.p
              key="empty-history"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1, transition: enter('base') }}
              exit={{ opacity: 0, transition: exit('fast') }}
              className="m-0 text-small leading-[1.45] text-muted"
            >
              Brak zapisanych wpisów. Tutaj zobaczysz swoje postępy i notatki.
            </motion.p>
          ) : (
            <motion.div
              key="history-list"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1, transition: enter('base') }}
              exit={{ opacity: 0, transition: exit('fast') }}
              className="flex min-w-0 flex-col gap-3.5"
            >
              <ul className="m-0 flex min-w-0 list-none flex-col gap-2 p-0">
                <AnimatePresence initial={false}>
                  {entries.map((entry, idx) => {
                    const dayLabel = formatDayLabel(entry.day, today)
                    const isDeleting = deletingEntryId === entry.id
                    const isConfirming = confirmDeleteId === entry.id
                    const itemTransition =
                      idx >= batchStart
                        ? { ...enter('base'), delay: Math.min(idx - batchStart, 4) * 0.04 }
                        : enter('base')

                    return (
                      <motion.li
                        key={entry.id}
                        layout
                        initial={{ opacity: 0, y: -8 }}
                        animate={{ opacity: 1, y: 0, transition: itemTransition }}
                        exit={{ opacity: 0, height: 0, transition: exit('fast') }}
                        className="overflow-hidden"
                      >
                        <div className="flex min-w-0 flex-col gap-3 rounded-tile bg-surface-2 px-3.5 py-3">
                          <div className="flex min-w-0 items-start justify-between gap-3">
                            <div className="flex min-w-0 flex-1 items-start gap-3">
                              <EntryIcon kind={entry.kind} />
                              <div className="flex min-w-0 flex-1 flex-col gap-1">
                                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                  <span className="text-ui font-semibold text-text">
                                    {formatEntrySummary(entry)}
                                  </span>
                                  <span className="text-caption text-muted">{dayLabel}</span>
                                  {entry.isShared && (
                                    <Badge tone="accent-soft" className="text-tiny">
                                      Widoczne dla kibiców
                                    </Badge>
                                  )}
                                </div>
                                {entry.note && (
                                  <p className="m-0 text-small leading-[1.45] break-words [overflow-wrap:anywhere] whitespace-pre-wrap text-text-secondary">
                                    {entry.note}
                                  </p>
                                )}
                              </div>
                            </div>

                            {canDelete && !isConfirming && (
                              <IconButton
                                label={`Usuń wpis: ${formatEntrySummary(entry)} (${dayLabel})`}
                                disabled={submitting}
                                className="border-transparent bg-transparent text-muted hover:border-danger-border hover:text-danger"
                                onClick={() => setConfirmDeleteId(entry.id)}
                              >
                                <Trash2 size={16} aria-hidden="true" />
                              </IconButton>
                            )}
                          </div>

                          {canDelete && isConfirming && (
                            <div className="flex flex-col gap-3 rounded-tile border border-danger-border bg-danger-soft p-3.5">
                              <p className="m-0 text-small leading-[1.45] text-text">
                                Usunąć ten wpis? Statystyki celu zostaną przeliczone, a powiązane
                                posty w Społeczności znikną.
                              </p>
                              <div className="flex flex-wrap gap-2">
                                <Button
                                  variant="danger"
                                  size="md"
                                  disabled={submitting}
                                  icon={
                                    isDeleting ? (
                                      <Loader2
                                        size={16}
                                        className="animate-spin"
                                        aria-hidden="true"
                                      />
                                    ) : (
                                      <Trash2 size={16} aria-hidden="true" />
                                    )
                                  }
                                  onClick={() => void handleConfirmDelete(entry.id)}
                                >
                                  {isDeleting ? 'Usuwanie…' : 'Usuń wpis'}
                                </Button>
                                <Button
                                  variant="outline"
                                  size="md"
                                  disabled={submitting}
                                  onClick={() => setConfirmDeleteId(null)}
                                >
                                  Anuluj
                                </Button>
                              </div>
                            </div>
                          )}
                        </div>
                      </motion.li>
                    )
                  })}
                </AnimatePresence>
              </ul>

              {nextCursor && (
                <Button
                  variant="secondary"
                  size="md"
                  block
                  disabled={loadingMore}
                  icon={
                    loadingMore ? (
                      <Loader2 size={16} className="animate-spin" aria-hidden="true" />
                    ) : undefined
                  }
                  onClick={() => void onLoadMore()}
                >
                  {loadingMore ? 'Wczytywanie…' : 'Pokaż starsze wpisy'}
                </Button>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      )}
    </Card>
  )
}
