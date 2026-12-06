import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Award, Check, Loader2, Send, Sparkles, TrendingUp, X } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { ApiError } from '../../api/client'
import type { CreateGoalInput, Goal } from '../../api/goals'
import { AMOUNT_MAX, NOTE_MAX_LENGTH, apiUpdateMilestonePost } from '../../api/progress'
import type { CelebrationState } from '../../hooks/useGoalProgress'
import { celebrateBurst, celebrateGoalComplete } from '../../lib/celebrate'
import { SPRING, enter, exit, isDesktopModalViewport } from '../../lib/motion'
import { milestoneBody, milestoneHeadline } from '../../utils/progressFormat'
import { Button, IconButton, IconTile, Overline, TextArea } from '../ui'

interface MilestoneCelebrationModalProps {
  celebration: CelebrationState | null
  onClose: () => void
  onStartNewGoal: (prefill: Partial<CreateGoalInput>) => void
}

function buildAmbitiousTarget(goal: Goal): number | null {
  if (goal.type === 'amount' && goal.targetValue) {
    const increased = goal.targetValue * 1.25
    const rounded =
      increased >= 500 ? Math.ceil(increased / 100) * 100 : Math.round(increased * 100) / 100
    return Math.min(AMOUNT_MAX, rounded)
  }
  if (goal.type === 'weekly_count' && goal.targetValue) {
    return Math.min(7, goal.targetValue + 1)
  }
  return goal.targetValue
}

/**
 * Dialog świętowania kamienia milowego lub ukończenia celu (100%, US03).
 * Dla celu publicznego pozwala dopisać/edytować tekst „Pochwal się społeczności” (PATCH /api/posts/:id).
 * Dla kamieni milowych odpala średni wybuch, a dla 100% konfetti przez canvas-confetti.
 */
export function MilestoneCelebrationModal({
  celebration,
  onClose,
  onStartNewGoal,
}: MilestoneCelebrationModalProps) {
  const previousActiveElement = useRef<HTMLElement | null>(null)
  const [saving, setSaving] = useState(false)
  const isOpen = Boolean(celebration)

  if (!isOpen && saving) {
    setSaving(false)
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
        if (saving) {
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
  }, [isOpen, onClose, saving])

  return (
    <AnimatePresence>
      {celebration && (
        <MilestoneCelebrationDialog
          key={celebration.entryId}
          celebration={celebration}
          saving={saving}
          onSavingChange={setSaving}
          onClose={onClose}
          onStartNewGoal={onStartNewGoal}
        />
      )}
    </AnimatePresence>
  )
}

function MilestoneCelebrationDialog({
  celebration,
  saving,
  onSavingChange,
  onClose,
  onStartNewGoal,
}: {
  celebration: CelebrationState
  saving: boolean
  onSavingChange: (saving: boolean) => void
  onClose: () => void
  onStartNewGoal: (prefill: Partial<CreateGoalInput>) => void
}) {
  const [shareText, setShareText] = useState(celebration.initialShareText)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState<string | undefined>(undefined)
  const [isDesktop] = useState(isDesktopModalViewport)

  const { event, goal } = celebration
  const isCompleted = event.kind === 'completed'
  const postId = event.postId

  const celebratedRef = useRef(false)
  useEffect(() => {
    if (celebratedRef.current) return
    celebratedRef.current = true
    if (isCompleted) {
      celebrateGoalComplete()
    } else {
      celebrateBurst(null, 'medium')
    }
  }, [isCompleted])

  const handleSaveShare = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!postId || saving) return
    setError(undefined)

    const trimmed = shareText.trim()
    if (trimmed.length > NOTE_MAX_LENGTH) {
      setError(`Wpis może mieć najwyżej ${NOTE_MAX_LENGTH} znaków`)
      return
    }

    onSavingChange(true)
    try {
      await apiUpdateMilestonePost(postId, trimmed || null)
      setSaved(true)
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        setError(err.fields?.content ?? err.message)
      } else {
        setError('Nie udało się zapisać wpisu. Spróbuj ponownie.')
      }
    } finally {
      onSavingChange(false)
    }
  }

  const handleSameGoal = () => {
    onClose()
    onStartNewGoal({
      title: goal.title,
      description: goal.description,
      category: goal.category,
      type: goal.type,
      targetValue: goal.targetValue,
      isPublic: goal.isPublic,
    })
  }

  const handleAmbitiousGoal = () => {
    onClose()
    onStartNewGoal({
      title: goal.title,
      description: goal.description,
      category: goal.category,
      type: goal.type,
      targetValue: buildAmbitiousTarget(goal),
      isPublic: goal.isPublic,
    })
  }

  return (
    <motion.dialog
      open
      aria-modal="true"
      aria-labelledby="milestone-celebration-title"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1, transition: enter('base') }}
      exit={{ opacity: 0, transition: exit('base') }}
      className="fixed inset-0 z-50 m-0 flex h-dvh max-h-none w-full max-w-full items-end justify-center overflow-hidden border-none bg-overlay p-0 text-text sm:items-center sm:p-4"
    >
      <motion.div
        initial={isDesktop ? { opacity: 0, scale: 0.96 } : { y: '100%' }}
        animate={
          isDesktop ? { opacity: 1, scale: 1, transition: SPRING } : { y: 0, transition: SPRING }
        }
        exit={
          isDesktop
            ? { opacity: 0, scale: 0.96, transition: exit('base') }
            : { y: '100%', transition: exit('base') }
        }
        className="flex max-h-full w-full min-w-0 max-w-full flex-col gap-5 overflow-x-hidden overflow-y-auto rounded-t-sheet border-t border-border bg-surface p-5 pb-7 sm:max-h-[90vh] sm:max-w-lg sm:rounded-sheet sm:border sm:p-7"
      >
        <div className="flex min-w-0 shrink-0 items-start justify-between gap-3">
          <div className="flex min-w-0 flex-1 items-center gap-3.5">
            <IconTile size="lg">
              {isCompleted ? <Award size={28} /> : <Sparkles size={26} />}
            </IconTile>
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <Overline accent>{isCompleted ? '100% · Cel ukończony' : 'Kamień milowy'}</Overline>
              <h2
                id="milestone-celebration-title"
                className="m-0 font-display text-heading font-bold break-words text-text"
              >
                {milestoneHeadline(event.key)}
              </h2>
            </div>
          </div>
          <IconButton
            label="Zamknij gratulacje"
            disabled={saving}
            onClick={() => {
              if (!saving) onClose()
            }}
          >
            <X size={20} aria-hidden="true" />
          </IconButton>
        </div>

        <p className="m-0 shrink-0 text-body leading-[1.5] break-words [overflow-wrap:anywhere] text-text-secondary">
          {milestoneBody(event.key, goal)}
        </p>

        {postId && (
          <form
            onSubmit={handleSaveShare}
            noValidate
            className="flex min-w-0 shrink-0 flex-col gap-3 rounded-tile border border-border bg-surface-2 p-4"
          >
            <TextArea
              label="Pochwal się społeczności"
              id="sg-milestone-share"
              rows={3}
              maxLength={NOTE_MAX_LENGTH}
              placeholder="Jak udało Ci się tu dotrzeć? Kilka słów dla innych pod Twoim aliasem."
              value={shareText}
              disabled={saving}
              error={error}
              hint="Twój kamień milowy trafił już do Społeczności. Możesz dodać albo zmienić swój komentarz."
              labelAside={
                <span className="text-caption text-muted">
                  {shareText.length}/{NOTE_MAX_LENGTH}
                </span>
              }
              onChange={(e) => {
                setShareText(e.target.value)
                if (saved) setSaved(false)
                if (error) setError(undefined)
              }}
            />

            {saved && (
              <output className="m-0 flex items-center gap-1.5 text-small font-medium text-accent-light">
                <Check size={16} aria-hidden="true" />
                <span>Zapisano tekst w Społeczności.</span>
              </output>
            )}

            <Button
              type="submit"
              variant="primary"
              size="md"
              block
              disabled={saving}
              icon={
                saving ? (
                  <Loader2 size={16} className="animate-spin" aria-hidden="true" />
                ) : (
                  <Send size={16} aria-hidden="true" />
                )
              }
            >
              {saving ? 'Zapisywanie…' : saved ? 'Zaktualizuj wpis' : 'Pochwal się społeczności'}
            </Button>
          </form>
        )}

        {isCompleted && (
          <div className="flex min-w-0 shrink-0 flex-col gap-2.5 rounded-tile border border-border bg-surface-2 p-4">
            <span className="text-ui font-semibold text-text">Co dalej?</span>
            <p className="m-0 text-small leading-[1.45] text-muted">
              Możesz od razu wyznaczyć kolejny cel z wypełnionym formularzem.
            </p>
            <div className="mt-1 flex flex-col gap-2 sm:flex-row">
              <Button
                variant={postId ? 'secondary' : 'primary'}
                size="md"
                block
                icon={<TrendingUp size={16} aria-hidden="true" />}
                onClick={handleAmbitiousGoal}
              >
                Ambitniejszy cel
              </Button>
              <Button variant="outline" size="md" block onClick={handleSameGoal}>
                Taki sam cel
              </Button>
            </div>
          </div>
        )}

        <Button
          variant={postId || isCompleted ? 'outline' : 'primary'}
          size="lg"
          block
          className="shrink-0"
          disabled={saving}
          onClick={onClose}
        >
          {postId && !saved ? 'Pomiń na razie' : 'Zamknij'}
        </Button>
      </motion.div>
    </motion.dialog>
  )
}
