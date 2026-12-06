import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Loader2, Plus, X } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { ApiError } from '../../api/client'
import type { Goal } from '../../api/goals'
import { AMOUNT_MAX, NOTE_MAX_LENGTH, type AddProgressInput } from '../../api/progress'
import type { SubmitProgressOptions, SubmitProgressResult } from '../../hooks/useGoalProgress'
import { enter, exit, isDesktopModalViewport } from '../../lib/motion'
import { formatPln } from '../../utils/progressFormat'
import { Button, IconButton, Overline, TextArea, TextField } from '../ui'

interface CustomAmountModalProps {
  isOpen: boolean
  goal: Goal
  initialNote: string
  initialShareNote: boolean
  submitting: boolean
  onClose: () => void
  onSubmit: (
    input: AddProgressInput,
    options?: SubmitProgressOptions
  ) => Promise<SubmitProgressResult>
  onSuccess: () => void
}

export function CustomAmountModal({
  isOpen,
  goal,
  initialNote,
  initialShareNote,
  submitting,
  onClose,
  onSubmit,
  onSuccess,
}: CustomAmountModalProps) {
  const previousActiveElement = useRef<HTMLElement | null>(null)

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
        <CustomAmountDialog
          key="custom-amount-dialog"
          goal={goal}
          initialNote={initialNote}
          initialShareNote={initialShareNote}
          submitting={submitting}
          onClose={onClose}
          onSubmit={onSubmit}
          onSuccess={onSuccess}
        />
      )}
    </AnimatePresence>
  )
}

function CustomAmountDialog({
  goal,
  initialNote,
  initialShareNote,
  submitting,
  onClose,
  onSubmit,
  onSuccess,
}: Omit<CustomAmountModalProps, 'isOpen'>) {
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState(initialNote)
  const [shareNote, setShareNote] = useState(initialShareNote)
  const [amountError, setAmountError] = useState<string | undefined>(undefined)
  const [noteError, setNoteError] = useState<string | undefined>(undefined)
  const [isDesktop] = useState(isDesktopModalViewport)

  const formRef = useRef<HTMLFormElement>(null)

  useEffect(() => {
    const focusTimer = window.setTimeout(() => {
      formRef.current?.querySelector<HTMLInputElement>('#sg-custom-amount')?.focus()
    }, 0)

    return () => {
      window.clearTimeout(focusTimer)
    }
  }, [])

  const target = goal.targetValue ?? 0
  const total = goal.stats.total ?? 0
  const remaining = Math.max(0, Math.round((target - total) * 100) / 100)
  const amountHint =
    remaining > 0
      ? `Do celu zostało ${formatPln(remaining)}.`
      : 'Kwota docelowa została już osiągnięta.'

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setAmountError(undefined)
    setNoteError(undefined)

    const raw = amount.trim().replace(/\s+/g, '').replace(',', '.')
    const parsed = Number(raw)
    let hasError = false

    if (!raw || Number.isNaN(parsed) || !Number.isFinite(parsed) || parsed <= 0) {
      setAmountError('Podaj kwotę większą od 0 zł')
      hasError = true
    } else if (parsed > AMOUNT_MAX) {
      setAmountError('Kwota może wynosić najwyżej 10 000 000 zł')
      hasError = true
    }

    const trimmedNote = note.trim()
    if (trimmedNote.length > NOTE_MAX_LENGTH) {
      setNoteError(`Notatka może mieć najwyżej ${NOTE_MAX_LENGTH} znaków`)
      hasError = true
    }

    if (hasError) return

    const roundedAmount = Math.round(parsed * 100) / 100
    const result = await onSubmit(
      {
        kind: 'deposit',
        amount: roundedAmount,
        note: trimmedNote || null,
        shareNote: goal.isPublic && shareNote && trimmedNote.length > 0,
      },
      { handledFields: ['amount', 'note'] }
    )

    if (result.ok) {
      onSuccess()
      onClose()
      return
    }

    if (result.error instanceof ApiError && result.error.fields) {
      if (result.error.fields.amount) setAmountError(result.error.fields.amount)
      if (result.error.fields.note) setNoteError(result.error.fields.note)
    }
  }

  return (
    <motion.dialog
      open
      aria-modal="true"
      aria-labelledby="custom-amount-title"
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
        className="flex max-h-full w-full min-w-0 max-w-full flex-col gap-4 overflow-x-hidden overflow-y-auto rounded-t-sheet border-t border-border bg-surface p-5 pb-7 sm:max-h-[90vh] sm:max-w-lg sm:rounded-sheet sm:border sm:p-7"
      >
        <div className="flex min-w-0 shrink-0 items-start justify-between gap-3">
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <Overline accent className="truncate">
              {goal.title}
            </Overline>
            <h2
              id="custom-amount-title"
              className="m-0 font-display text-title font-bold text-text"
            >
              Inna kwota
            </h2>
          </div>
          <IconButton
            label="Zamknij okno wpłaty"
            disabled={submitting}
            onClick={() => {
              if (!submitting) onClose()
            }}
          >
            <X size={20} aria-hidden="true" />
          </IconButton>
        </div>

        <form ref={formRef} onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
          <TextField
            label="Kwota wpłaty (zł)"
            id="sg-custom-amount"
            type="text"
            inputMode="decimal"
            autoComplete="off"
            placeholder="Np. 250"
            value={amount}
            disabled={submitting}
            error={amountError}
            hint={amountHint}
            onChange={(e) => {
              setAmount(e.target.value)
              if (amountError) setAmountError(undefined)
            }}
          />

          <TextArea
            label="Notatka (opcjonalnie)"
            id="sg-custom-amount-note"
            rows={2}
            maxLength={NOTE_MAX_LENGTH}
            placeholder="Np. premia odłożona prosto na ratę"
            value={note}
            disabled={submitting}
            error={noteError}
            labelAside={
              <span className="text-caption text-muted">
                {note.length}/{NOTE_MAX_LENGTH}
              </span>
            }
            onChange={(e) => {
              setNote(e.target.value)
              if (noteError) setNoteError(undefined)
            }}
          />

          {goal.isPublic && (
            <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-ui text-text-secondary">
              <input
                type="checkbox"
                checked={shareNote}
                disabled={submitting}
                onChange={(e) => setShareNote(e.target.checked)}
                className="size-5 shrink-0 cursor-pointer accent-accent"
              />
              <span>Pokaż notatkę kibicom</span>
            </label>
          )}

          <div className="mt-1 flex flex-col gap-2">
            <Button
              type="submit"
              variant="primary"
              size="xl"
              block
              disabled={submitting}
              icon={
                submitting ? (
                  <Loader2 size={18} className="animate-spin" aria-hidden="true" />
                ) : (
                  <Plus size={18} strokeWidth={2.5} aria-hidden="true" />
                )
              }
            >
              {submitting ? 'Zapisywanie…' : 'Dodaj wpłatę'}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="xl"
              block
              disabled={submitting}
              onClick={() => {
                if (!submitting) onClose()
              }}
            >
              Anuluj
            </Button>
          </div>
        </form>
      </motion.div>
    </motion.dialog>
  )
}
