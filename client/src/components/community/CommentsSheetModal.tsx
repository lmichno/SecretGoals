import { useEffect, useRef } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import type { FeedPost, PostComment } from '../../api/community'
import { enter, exit } from '../../lib/motion'
import { CommentsPanel } from './CommentsPanel'

interface CommentsSheetModalProps {
  isOpen: boolean
  post: FeedPost | null
  currentUserAlias: string
  loadedComments: PostComment[]
  appendedComments: PostComment[]
  nextCursor: string | null
  loading: boolean
  loadingMore: boolean
  error: string | null
  loadMoreError: string | null
  submitting: boolean
  deletingCommentId: string | null
  recentlyAddedId: string | null
  draft: string
  fieldError: string | null
  onClose: () => void
  onDraftChange: (value: string) => void
  onSubmit: () => Promise<void>
  onDelete: (commentId: string) => Promise<boolean>
  onLoadMore: () => Promise<void>
  onRetryLoad: () => void
}

/**
 * Mobilny dolny arkusz komentarzy (09-komentarze.png, S-kom-lista, S-kom-brak, S-kom-blad-pusty).
 * Wzorowany na AddGoalModal: <dialog open> z zarządzaniem fokusem, Escape i AnimatePresence.
 */
export function CommentsSheetModal({
  isOpen,
  post,
  submitting,
  onClose,
  ...panelProps
}: CommentsSheetModalProps) {
  const previousActiveElement = useRef<HTMLElement | null>(null)
  const inputRef = useRef<HTMLInputElement | null>(null)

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
      {isOpen && post && (
        <motion.dialog
          key="comments-sheet-dialog"
          open
          aria-modal="true"
          aria-labelledby="comments-sheet-title"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1, transition: enter('base') }}
          exit={{ opacity: 0, transition: exit('base') }}
          onClick={(e) => {
            if (e.target === e.currentTarget && !submitting) {
              onClose()
            }
          }}
          className="fixed inset-0 z-50 m-0 flex h-dvh max-h-none w-full max-w-full items-end justify-center overflow-hidden border-none bg-overlay p-0 text-text lg:hidden"
        >
          <motion.div
            initial={{ y: '100%' }}
            animate={{ y: 0, transition: enter('slow') }}
            exit={{ y: '100%', transition: exit('base') }}
            className="flex max-h-[82dvh] w-full min-w-0 flex-col overflow-hidden rounded-t-sheet border-t border-border bg-surface px-5 pt-5 pb-7"
          >
            <CommentsPanel
              post={post}
              submitting={submitting}
              inputId="sg-comment-mobile"
              inputRef={inputRef}
              onClose={onClose}
              {...panelProps}
            />
          </motion.div>
        </motion.dialog>
      )}
    </AnimatePresence>
  )
}
