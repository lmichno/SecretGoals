import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from 'react'
import { Award, Check, Loader2, Send, Sparkles, TrendingUp, X } from 'lucide-react'
import { ApiError } from '../../api/client'
import type { CreateGoalInput, Goal } from '../../api/goals'
import { AMOUNT_MAX, NOTE_MAX_LENGTH, apiUpdateMilestonePost } from '../../api/progress'
import type { CelebrationState } from '../../hooks/useGoalProgress'
import { milestoneBody, milestoneHeadline } from '../../utils/progressFormat'
import { Button, IconButton, IconTile, Overline, TextArea, cn } from '../ui'

interface MilestoneCelebrationModalProps {
  celebration: CelebrationState | null
  onClose: () => void
  onStartNewGoal: (prefill: Partial<CreateGoalInput>) => void
}

interface ConfettiPiece {
  left: string
  delay: string
  duration: string
  drift: string
  toneClass: string
  sizeClass: string
}

const CONFETTI_PIECES: ConfettiPiece[] = [
  {
    left: '7%',
    delay: '0s',
    duration: '2.2s',
    drift: '14px',
    toneClass: 'bg-accent',
    sizeClass: 'h-2.5 w-1.5',
  },
  {
    left: '13%',
    delay: '0.18s',
    duration: '2.5s',
    drift: '-18px',
    toneClass: 'bg-accent-light',
    sizeClass: 'h-2 w-2',
  },
  {
    left: '19%',
    delay: '0.06s',
    duration: '2.3s',
    drift: '12px',
    toneClass: 'bg-support',
    sizeClass: 'h-2.5 w-1.5',
  },
  {
    left: '25%',
    delay: '0.28s',
    duration: '2.6s',
    drift: '-10px',
    toneClass: 'bg-text-secondary',
    sizeClass: 'h-1.5 w-2.5',
  },
  {
    left: '31%',
    delay: '0.12s',
    duration: '2.4s',
    drift: '20px',
    toneClass: 'bg-accent',
    sizeClass: 'h-2 w-2',
  },
  {
    left: '37%',
    delay: '0.34s',
    duration: '2.2s',
    drift: '-14px',
    toneClass: 'bg-accent-lighter',
    sizeClass: 'h-2.5 w-1.5',
  },
  {
    left: '43%',
    delay: '0.08s',
    duration: '2.7s',
    drift: '8px',
    toneClass: 'bg-support',
    sizeClass: 'h-2 w-2',
  },
  {
    left: '49%',
    delay: '0.22s',
    duration: '2.3s',
    drift: '-22px',
    toneClass: 'bg-accent',
    sizeClass: 'h-1.5 w-2.5',
  },
  {
    left: '55%',
    delay: '0.04s',
    duration: '2.5s',
    drift: '16px',
    toneClass: 'bg-accent-light',
    sizeClass: 'h-2.5 w-1.5',
  },
  {
    left: '61%',
    delay: '0.3s',
    duration: '2.4s',
    drift: '-12px',
    toneClass: 'bg-text-secondary',
    sizeClass: 'h-2 w-2',
  },
  {
    left: '67%',
    delay: '0.14s',
    duration: '2.6s',
    drift: '18px',
    toneClass: 'bg-accent',
    sizeClass: 'h-2.5 w-1.5',
  },
  {
    left: '73%',
    delay: '0.26s',
    duration: '2.2s',
    drift: '-16px',
    toneClass: 'bg-support',
    sizeClass: 'h-1.5 w-2.5',
  },
  {
    left: '79%',
    delay: '0.1s',
    duration: '2.5s',
    drift: '10px',
    toneClass: 'bg-accent-light',
    sizeClass: 'h-2 w-2',
  },
  {
    left: '85%',
    delay: '0.32s',
    duration: '2.4s',
    drift: '-18px',
    toneClass: 'bg-accent',
    sizeClass: 'h-2.5 w-1.5',
  },
  {
    left: '91%',
    delay: '0.16s',
    duration: '2.7s',
    drift: '-12px',
    toneClass: 'bg-support',
    sizeClass: 'h-2 w-2',
  },
  {
    left: '22%',
    delay: '0.45s',
    duration: '2.3s',
    drift: '16px',
    toneClass: 'bg-accent-lighter',
    sizeClass: 'h-2 w-2',
  },
  {
    left: '46%',
    delay: '0.42s',
    duration: '2.5s',
    drift: '-14px',
    toneClass: 'bg-accent',
    sizeClass: 'h-2.5 w-1.5',
  },
  {
    left: '69%',
    delay: '0.48s',
    duration: '2.4s',
    drift: '12px',
    toneClass: 'bg-text-secondary',
    sizeClass: 'h-1.5 w-2.5',
  },
]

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

function SubtleConfetti() {
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-50 overflow-hidden">
      {CONFETTI_PIECES.map((piece, idx) => {
        const style = {
          left: piece.left,
          '--sg-delay': piece.delay,
          '--sg-dur': piece.duration,
          '--sg-drift': piece.drift,
        } as CSSProperties
        return (
          <span
            key={idx}
            style={style}
            className={cn(
              'sg-confetti-piece absolute top-0 rounded-[2px] opacity-0',
              piece.toneClass,
              piece.sizeClass
            )}
          />
        )
      })}
    </div>
  )
}

/**
 * Dialog świętowania kamienia milowego lub ukończenia celu (100%, US03).
 * Dla celu publicznego pozwala dopisać/edytować tekst „Pochwal się społeczności” (PATCH /api/posts/:id).
 * Dla 100% pokazuje stonowane konfetti (respektujące prefers-reduced-motion) i propozycję kolejnego celu.
 */
export function MilestoneCelebrationModal({
  celebration,
  onClose,
  onStartNewGoal,
}: MilestoneCelebrationModalProps) {
  if (!celebration) return null
  return (
    <MilestoneCelebrationDialog
      key={celebration.entryId}
      celebration={celebration}
      onClose={onClose}
      onStartNewGoal={onStartNewGoal}
    />
  )
}

function MilestoneCelebrationDialog({
  celebration,
  onClose,
  onStartNewGoal,
}: {
  celebration: CelebrationState
  onClose: () => void
  onStartNewGoal: (prefill: Partial<CreateGoalInput>) => void
}) {
  const [shareText, setShareText] = useState(celebration.initialShareText)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState<string | undefined>(undefined)

  const previousActiveElement = useRef<HTMLElement | null>(null)

  useEffect(() => {
    previousActiveElement.current = document.activeElement as HTMLElement | null
    const originalOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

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
      document.body.style.overflow = originalOverflow
      window.removeEventListener('keydown', handleKeyDown)
      if (
        previousActiveElement.current &&
        typeof previousActiveElement.current.focus === 'function'
      ) {
        previousActiveElement.current.focus()
      }
    }
  }, [onClose, saving])

  const { event, goal } = celebration
  const isCompleted = event.kind === 'completed'
  const postId = event.postId

  const handleSaveShare = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!postId || saving) return
    setError(undefined)

    const trimmed = shareText.trim()
    if (trimmed.length > NOTE_MAX_LENGTH) {
      setError(`Wpis może mieć najwyżej ${NOTE_MAX_LENGTH} znaków`)
      return
    }

    setSaving(true)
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
      setSaving(false)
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
    <>
      {isCompleted && <SubtleConfetti />}
      <dialog
        open
        aria-modal="true"
        aria-labelledby="milestone-celebration-title"
        className="fixed inset-0 z-50 m-0 flex h-full max-h-none w-full max-w-none items-end justify-center border-none bg-overlay p-0 text-text sm:items-center sm:p-4"
      >
        <div className="flex max-h-full w-full max-w-lg flex-col gap-5 overflow-y-auto rounded-t-sheet border-t border-border bg-surface p-5 pb-7 sm:max-h-[90vh] sm:rounded-sheet sm:border sm:p-7">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3.5">
              <IconTile size="lg">
                {isCompleted ? <Award size={28} /> : <Sparkles size={26} />}
              </IconTile>
              <div className="flex flex-col gap-0.5">
                <Overline accent>{isCompleted ? '100% · Cel ukończony' : 'Kamień milowy'}</Overline>
                <h2
                  id="milestone-celebration-title"
                  className="m-0 font-display text-heading font-bold text-text"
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

          <p className="m-0 text-body leading-[1.5] text-text-secondary">
            {milestoneBody(event.key, goal)}
          </p>

          {postId && (
            <form
              onSubmit={handleSaveShare}
              noValidate
              className="flex flex-col gap-3 rounded-tile border border-border bg-surface-2 p-4"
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
            <div className="flex flex-col gap-2.5 rounded-tile border border-border bg-surface-2 p-4">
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
            disabled={saving}
            onClick={onClose}
          >
            {postId && !saved ? 'Pomiń na razie' : 'Zamknij'}
          </Button>
        </div>
      </dialog>
    </>
  )
}
