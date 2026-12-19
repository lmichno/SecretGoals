import { AlertCircle, CheckCircle2, X } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import type { CommunityToastState } from '../../hooks/useCommunityFeed'
import { enter, exit } from '../../lib/motion'
import { Button, cn } from '../ui'

interface CommunityToastProps {
  toast: CommunityToastState | null
  onDismiss: () => void
}

/**
 * Toast potwierdzeń i błędów w Społeczności (S-kom-wyslano, Flow 5).
 * Na mobile ponad dolną nawigacją, na desktopie w prawym dolnym rogu.
 */
export function CommunityToast({ toast, onDismiss }: CommunityToastProps) {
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
            'fixed inset-x-4 bottom-[100px] z-[60] flex max-w-[calc(100vw-2rem)] items-center gap-2.5 rounded-tile border px-3.5 py-2.5 lg:right-8 lg:bottom-8 lg:left-auto lg:w-full lg:max-w-md',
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

          {isError && toast.retryAction && (
            <Button
              variant="ghost"
              size="sm"
              className="h-11 shrink-0 px-2.5 font-bold text-danger hover:text-text"
              onClick={() => {
                const retry = toast.retryAction
                onDismiss()
                if (retry) void retry()
              }}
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
