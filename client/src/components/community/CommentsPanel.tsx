import { useEffect, useRef, useState, type FormEvent, type RefObject } from 'react'
import { AlertCircle, AlertTriangle, Loader2, MessageCircle, Send, Trash2, X } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { COMMENT_MAX_LENGTH, type FeedPost, type PostComment } from '../../api/community'
import { enter, exit } from '../../lib/motion'
import { formatRelativeTime, getPostCardPresentation } from '../../utils/communityFormat'
import { Avatar, Button, IconButton, cn } from '../ui'

interface CommentsPanelProps {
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
  inputId: string
  inputRef?: RefObject<HTMLInputElement | null>
  /** Jeśli podane, wyświetla przycisk zamknięcia (widok mobilnego arkusza). */
  onClose?: () => void
  onDraftChange: (value: string) => void
  onSubmit: () => Promise<void>
  onDelete: (commentId: string) => Promise<boolean>
  onLoadMore: () => Promise<void>
  onRetryLoad: () => void
}

interface CommentItemProps {
  comment: PostComment
  highlighted: boolean
  confirming: boolean
  deleting: boolean
  submitting: boolean
  onRequestDelete: (id: string) => void
  onCancelDelete: () => void
  onConfirmDelete: (id: string) => Promise<void>
}

function CommentItem({
  comment,
  highlighted,
  confirming,
  deleting,
  submitting,
  onRequestDelete,
  onCancelDelete,
  onConfirmDelete,
}: CommentItemProps) {
  const relativeTime = formatRelativeTime(comment.createdAt)
  const authorLabel = comment.isMine ? `${comment.author.alias} (Ty)` : comment.author.alias

  return (
    <motion.li
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0, transition: enter('base') }}
      exit={{ opacity: 0, height: 0, transition: exit('fast') }}
      className="overflow-hidden"
    >
      <div
        className={cn(
          'flex flex-col gap-2.5',
          highlighted && 'rounded-control border border-accent/40 bg-accent-subtle px-3 py-2.5'
        )}
      >
        <div className="flex items-start gap-2.5">
          <Avatar
            alias={comment.author.alias}
            size="sm"
            tone={comment.isMine ? 'accent' : 'support'}
            className="mt-0.5 size-[34px] rounded-[11px]"
          />
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="text-caption text-muted">
              {authorLabel} · {relativeTime}
            </span>
            <p className="m-0 text-ui leading-[1.45] break-words [overflow-wrap:anywhere] whitespace-pre-wrap text-text">
              {comment.content}
            </p>
          </div>
          {comment.canDelete && !confirming && (
            <button
              type="button"
              aria-label={`Usuń komentarz użytkownika ${comment.author.alias}`}
              disabled={submitting || deleting}
              onClick={() => onRequestDelete(comment.id)}
              className="inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-chip text-muted hover:text-danger disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Trash2 size={16} aria-hidden="true" />
            </button>
          )}
        </div>

        {comment.canDelete && confirming && (
          <div className="flex flex-col gap-2.5 rounded-tile border border-danger-border bg-danger-soft p-3">
            <p className="m-0 text-small leading-[1.4] text-text">Usunąć ten komentarz?</p>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="danger"
                size="sm"
                disabled={deleting}
                icon={
                  deleting ? (
                    <Loader2 size={15} className="animate-spin" aria-hidden="true" />
                  ) : (
                    <Trash2 size={15} aria-hidden="true" />
                  )
                }
                onClick={() => void onConfirmDelete(comment.id)}
              >
                {deleting ? 'Usuwanie…' : 'Usuń'}
              </Button>
              <Button variant="outline" size="sm" disabled={deleting} onClick={onCancelDelete}>
                Anuluj
              </Button>
            </div>
          </div>
        )}
      </div>
    </motion.li>
  )
}

/**
 * Panel komentarzy współdzielony między prawą kolumną desktopową i dolnym arkuszem mobilnym
 * (09-komentarze.png, S-kom-brak, S-kom-blad-pusty, S-kom-wyslano).
 */
export function CommentsPanel({
  post,
  currentUserAlias,
  loadedComments,
  appendedComments,
  nextCursor,
  loading,
  loadingMore,
  error,
  loadMoreError,
  submitting,
  deletingCommentId,
  recentlyAddedId,
  draft,
  fieldError,
  inputId,
  inputRef,
  onClose,
  onDraftChange,
  onSubmit,
  onDelete,
  onLoadMore,
  onRetryLoad,
}: CommentsPanelProps) {
  const [confirmDelete, setConfirmDelete] = useState<{
    postId: string
    commentId: string
  } | null>(null)
  const listBottomRef = useRef<HTMLDivElement | null>(null)

  const confirmDeleteId = post && confirmDelete?.postId === post.id ? confirmDelete.commentId : null

  useEffect(() => {
    if (recentlyAddedId) {
      listBottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
    }
  }, [recentlyAddedId])

  if (!post) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-2 text-center text-muted">
        <MessageCircle size={24} aria-hidden="true" />
        <p className="m-0 text-small">Wybierz wpis, aby zobaczyć komentarze.</p>
      </div>
    )
  }

  const presentation = getPostCardPresentation(post)
  const hasAnyComments = loadedComments.length > 0 || appendedComments.length > 0
  const trimmedLength = draft.trim().length
  const isOverLimit = trimmedLength > COMMENT_MAX_LENGTH
  const errorId = `${inputId}-err`

  const handleFormSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    void onSubmit()
  }

  const handleConfirmDelete = async (commentId: string) => {
    const deleted = await onDelete(commentId)
    if (deleted) {
      setConfirmDelete((current) => (current?.commentId === commentId ? null : current))
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <div className="flex shrink-0 items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <h2
            id={onClose ? 'comments-sheet-title' : undefined}
            className={cn(
              'm-0 font-bold text-text',
              onClose ? 'font-display text-[24px] leading-[1.15]' : 'font-sans text-label-lg'
            )}
          >
            Komentarze · {post.commentCount}
          </h2>
          <span className="truncate text-small text-muted">
            do wpisu: {presentation.commentsSubject}
          </span>
        </div>
        {onClose && (
          <IconButton label="Zamknij" disabled={submitting} onClick={onClose}>
            <X size={18} aria-hidden="true" />
          </IconButton>
        )}
      </div>

      <div className="scrollbar-none flex min-h-0 flex-1 flex-col gap-3.5 overflow-y-auto pr-0.5">
        {loading ? (
          <output aria-live="polite" className="flex items-center gap-2 py-6 text-small text-muted">
            <Loader2 size={16} className="animate-spin text-accent" aria-hidden="true" />
            <span>Wczytywanie komentarzy…</span>
          </output>
        ) : error ? (
          <div
            role="alert"
            className="flex flex-col items-start gap-2.5 rounded-tile border border-danger-border bg-danger-soft p-3.5"
          >
            <div className="flex items-center gap-2 text-small text-danger">
              <AlertTriangle size={18} className="shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
            <Button variant="secondary" size="sm" onClick={onRetryLoad}>
              Ponów
            </Button>
          </div>
        ) : !hasAnyComments ? (
          <div className="flex flex-col items-center gap-2.5 px-2 py-6 text-center">
            <div
              aria-hidden="true"
              className="flex size-12 shrink-0 items-center justify-center rounded-tile bg-support-soft text-support"
            >
              <MessageCircle size={24} />
            </div>
            <span className="text-body font-semibold text-text">Nikt jeszcze nie skomentował</span>
            <span className="text-small leading-[1.45] text-muted">
              Napisz coś wspierającego jako pierwszy.
            </span>
          </div>
        ) : (
          <>
            {loadedComments.length > 0 && (
              <ul className="m-0 flex list-none flex-col gap-3.5 p-0">
                <AnimatePresence initial={false}>
                  {loadedComments.map((comment) => (
                    <CommentItem
                      key={comment.id}
                      comment={comment}
                      highlighted={comment.id === recentlyAddedId}
                      confirming={confirmDeleteId === comment.id}
                      deleting={deletingCommentId === comment.id}
                      submitting={submitting}
                      onRequestDelete={(commentId) =>
                        setConfirmDelete({ postId: post.id, commentId })
                      }
                      onCancelDelete={() => setConfirmDelete(null)}
                      onConfirmDelete={handleConfirmDelete}
                    />
                  ))}
                </AnimatePresence>
              </ul>
            )}

            {nextCursor && (
              <div className="flex flex-col gap-2">
                {loadMoreError && (
                  <p role="alert" className="m-0 text-small text-danger">
                    {loadMoreError}
                  </p>
                )}
                <Button
                  variant="secondary"
                  size="sm"
                  block
                  disabled={loadingMore}
                  icon={
                    loadingMore ? (
                      <Loader2 size={15} className="animate-spin" aria-hidden="true" />
                    ) : undefined
                  }
                  onClick={() => void onLoadMore()}
                >
                  {loadingMore ? 'Wczytywanie…' : 'Pokaż więcej komentarzy'}
                </Button>
              </div>
            )}

            {appendedComments.length > 0 && (
              <ul className="m-0 flex list-none flex-col gap-3.5 p-0">
                <AnimatePresence initial={false}>
                  {appendedComments.map((comment) => (
                    <CommentItem
                      key={comment.id}
                      comment={comment}
                      highlighted={comment.id === recentlyAddedId}
                      confirming={confirmDeleteId === comment.id}
                      deleting={deletingCommentId === comment.id}
                      submitting={submitting}
                      onRequestDelete={(commentId) =>
                        setConfirmDelete({ postId: post.id, commentId })
                      }
                      onCancelDelete={() => setConfirmDelete(null)}
                      onConfirmDelete={handleConfirmDelete}
                    />
                  ))}
                </AnimatePresence>
              </ul>
            )}

            <div ref={listBottomRef} />
          </>
        )}
      </div>

      <form onSubmit={handleFormSubmit} noValidate className="flex shrink-0 flex-col gap-2 pt-1">
        <div className="flex items-baseline justify-between gap-2">
          <label htmlFor={inputId} className="text-small text-muted">
            Twój komentarz jako {currentUserAlias}
          </label>
          {draft.length > 0 && (
            <span
              className={cn(
                'shrink-0 text-caption tabular-nums',
                isOverLimit ? 'font-semibold text-danger' : 'text-muted'
              )}
            >
              {draft.length}/{COMMENT_MAX_LENGTH}
            </span>
          )}
        </div>

        <div className="flex gap-2">
          <input
            ref={inputRef}
            id={inputId}
            type="text"
            placeholder="Napisz coś wspierającego"
            value={draft}
            disabled={submitting}
            aria-invalid={Boolean(fieldError)}
            aria-describedby={fieldError ? errorId : undefined}
            onChange={(e) => onDraftChange(e.target.value)}
            className={cn(
              'h-11 min-w-0 flex-1 rounded-chip border px-3 text-ui text-text placeholder:text-muted focus:border-accent focus:outline-none',
              onClose ? 'bg-bg' : 'bg-surface',
              fieldError ? 'border-danger-border' : 'border-border'
            )}
          />
          <button
            type="submit"
            aria-label="Wyślij komentarz"
            disabled={submitting}
            className="flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-chip bg-accent text-accent-ink disabled:cursor-wait disabled:opacity-60"
          >
            {submitting ? (
              <Loader2 size={18} className="animate-spin" aria-hidden="true" />
            ) : (
              <Send size={18} aria-hidden="true" />
            )}
          </button>
        </div>

        {fieldError && (
          <span
            id={errorId}
            role="alert"
            className="flex items-center gap-1.5 text-small text-danger"
          >
            <AlertCircle size={14} className="shrink-0" aria-hidden="true" />
            <span>{fieldError}</span>
          </span>
        )}
      </form>
    </div>
  )
}
