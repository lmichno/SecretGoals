import { useEffect, useRef, useState } from 'react'
import { X, Target } from 'lucide-react'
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
  const dialogRef = useRef<HTMLDialogElement>(null)
  const previousActiveElement = useRef<HTMLElement | null>(null)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (!isOpen) return

    previousActiveElement.current = document.activeElement as HTMLElement | null

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (submitting) {
          e.preventDefault()
          return
        }
        onClose()
      }
    }

    const originalOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', handleKeyDown)

    return () => {
      document.body.style.overflow = originalOverflow
      window.removeEventListener('keydown', handleKeyDown)
      if (
        previousActiveElement.current &&
        typeof previousActiveElement.current.focus === 'function'
      ) {
        previousActiveElement.current.focus()
      }
    }
  }, [isOpen, onClose, submitting])

  if (!isOpen) return null

  return (
    <dialog
      ref={dialogRef}
      open
      aria-modal="true"
      aria-labelledby="add-goal-title"
      className="fixed inset-0 z-50 m-0 flex h-dvh max-h-none w-full max-w-full items-end justify-center overflow-hidden border-none bg-overlay p-0 text-text sm:items-center sm:p-4"
    >
      <div className="flex max-h-full w-full min-w-0 max-w-full flex-col overflow-x-hidden overflow-y-auto rounded-t-sheet border-t border-border bg-surface p-5 sm:max-h-[90vh] sm:max-w-2xl sm:rounded-sheet sm:border sm:p-7">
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
          onSubmittingChange={setSubmitting}
        />
      </div>
    </dialog>
  )
}
