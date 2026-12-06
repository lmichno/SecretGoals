import { useEffect, useRef, useState } from 'react'
import { X, Target } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { enter, exit, isDesktopModalViewport } from '../../lib/motion'
import { IconButton } from '../ui'
import { AddGoalForm } from './AddGoalForm'
import type { CreateGoalInput, Goal } from '../../api/goals'

interface AddGoalModalProps {
  isOpen: boolean
  onClose: () => void
  onGoalCreated: (goal: Goal) => void
  initialValues?: Partial<CreateGoalInput>
}

export function AddGoalModal({ isOpen, onClose, onGoalCreated, initialValues }: AddGoalModalProps) {
  const previousActiveElement = useRef<HTMLElement | null>(null)
  const [submitting, setSubmitting] = useState(false)

  if (!isOpen && submitting) {
    setSubmitting(false)
  }

  useEffect(() => {
    if (!isOpen) return

    previousActiveElement.current = document.activeElement as HTMLElement | null
    const originalOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    return () => {
      document.body.style.overflow = originalOverflow
      if (
        previousActiveElement.current &&
        typeof previousActiveElement.current.focus === 'function'
      ) {
        previousActiveElement.current.focus()
      }
    }
  }, [isOpen])

  useEffect(() => {
    if (!isOpen) return

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (submitting) {
          e.preventDefault()
          return
        }
        onClose()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [isOpen, onClose, submitting])

  return (
    <AnimatePresence>
      {isOpen && (
        <AddGoalDialog
          key="add-goal-dialog"
          initialValues={initialValues}
          submitting={submitting}
          onSubmittingChange={setSubmitting}
          onClose={onClose}
          onGoalCreated={onGoalCreated}
        />
      )}
    </AnimatePresence>
  )
}

function AddGoalDialog({
  initialValues,
  submitting,
  onSubmittingChange,
  onClose,
  onGoalCreated,
}: {
  initialValues?: Partial<CreateGoalInput>
  submitting: boolean
  onSubmittingChange: (submitting: boolean) => void
  onClose: () => void
  onGoalCreated: (goal: Goal) => void
}) {
  const [isDesktop] = useState(isDesktopModalViewport)

  return (
    <motion.dialog
      open
      aria-modal="true"
      aria-labelledby="add-goal-title"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1, transition: enter('base') }}
      exit={{ opacity: 0, transition: exit('base') }}
      className="fixed inset-0 z-50 m-0 flex h-dvh max-h-none w-full max-w-full items-end justify-center overflow-hidden border-none bg-overlay p-0 text-text sm:items-center sm:p-4"
    >
      <motion.div
        initial={isDesktop ? { opacity: 0, scale: 0.96 } : { y: '100%' }}
        animate={
          isDesktop
            ? { opacity: 1, scale: 1, transition: enter('slow') }
            : { y: 0, transition: enter('slow') }
        }
        exit={
          isDesktop
            ? { opacity: 0, scale: 0.96, transition: exit('base') }
            : { y: '100%', transition: exit('base') }
        }
        className="flex max-h-full w-full min-w-0 max-w-full flex-col overflow-x-hidden overflow-y-auto rounded-t-sheet border-t border-border bg-surface p-5 sm:max-h-[90vh] sm:max-w-2xl sm:rounded-sheet sm:border sm:p-7"
      >
        <div className="mb-4 flex min-w-0 shrink-0 items-start justify-between gap-3">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <div className="flex size-11 shrink-0 items-center justify-center rounded-control bg-accent-soft text-accent">
              <Target size={22} aria-hidden="true" />
            </div>
            <div className="flex min-w-0 flex-1 flex-col">
              <h2 id="add-goal-title" className="m-0 font-display text-title font-bold text-text">
                Nowy cel
              </h2>
              <span className="text-caption text-muted">Zaplanuj swój kolejny krok lub nawyk</span>
            </div>
          </div>
          <IconButton
            label="Zamknij formularz"
            disabled={submitting}
            onClick={() => {
              if (!submitting) {
                onClose()
              }
            }}
          >
            <X size={20} aria-hidden="true" />
          </IconButton>
        </div>

        <AddGoalForm
          initialValues={initialValues}
          onSuccess={(newGoal) => {
            onGoalCreated(newGoal)
            onClose()
          }}
          onCancel={() => {
            if (!submitting) {
              onClose()
            }
          }}
          onSubmittingChange={onSubmittingChange}
        />
      </motion.div>
    </motion.dialog>
  )
}
