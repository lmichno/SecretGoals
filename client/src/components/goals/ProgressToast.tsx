import { AlertCircle, CheckCircle2, X } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import type { ProgressToastState } from '../../hooks/useGoalProgress'
import { enter, exit } from '../../lib/motion'
import { Button, cn } from '../ui'

interface ProgressToastProps {
  toast: ProgressToastState | null
  submitting: boolean
  onUndo: () => Promise<void>
  onRetry: () => Promise<void>
  onDismiss: () => void
}

/**
 * Toast po zapisie lub błędzie postępu (S-cele-zapisano / S-cele-blad-zapisu).
 * Na mobile nad dolną nawigacją, na desktopie w prawym dolnym rogu.
 */
export function ProgressToast({
  toast,
  submitting,
  onUndo,
  onRetry,
  onDismiss,
}: ProgressToastProps) {
  const isError = toast?.type === 'error'

  return (
    <AnimatePresence mode="wait">
      {toast && (
        <motion.div
          key={toast.id}
          role={isError ? 'alert' : 'status'}
          aria-live={isError ? 'assertive' : 'polite'}
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0, transition: enter('base') }}
          exit={{ opacity: 0, y: 8, transition: exit('fast') }}
          className={cn(
            'fixed inset-x-4 bottom-[100px] z-40 flex max-w-[calc(100vw-2rem)] items-center gap-2.5 rounded-tile border px-3.5 py-2.5 lg:right-8 lg:bottom-8 lg:left-auto lg:w-full lg:max-w-md',
            isError
              ? 'border-danger-border bg-danger-soft text-danger'
              : 'border-accent/40 bg-accent-subtle text-text'
          )}
        >
          {isError ? (
            <AlertCircle size={20} className="shrink-0 text-danger" aria-hidden="true" />
          ) : (
            <CheckCircle2 size={20} className="shrink-0 text-accent" aria-hidden="true" />
          )}

          <span className="min-w-0 flex-1 break-words text-ui leading-[1.4]">{toast.message}</span>

          {!isError && toast.undoEntryId && (
            <Button
              variant="ghost"
              size="sm"
              disabled={submitting}
              className="h-11 shrink-0 px-2.5 font-bold text-accent-light hover:text-accent-lighter"
              onClick={() => void onUndo()}
            >
              Cofnij
            </Button>
          )}

          {isError && toast.retryInput && (
            <Button
              variant="ghost"
              size="sm"
              disabled={submitting}
              className="h-11 shrink-0 px-2.5 font-bold text-danger hover:text-text"
              onClick={() => void onRetry()}
            >
              Ponów
            </Button>
          )}

          <button
            type="button"
            aria-label="Zamknij komunikat"
            onClick={onDismiss}
            className="inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-chip text-muted hover:text-text"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
