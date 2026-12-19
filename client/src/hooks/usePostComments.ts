import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError } from '../api/client'
import {
  COMMENTS_DEFAULT_LIMIT,
  apiAddComment,
  apiDeleteComment,
  apiGetComments,
  type PostComment,
} from '../api/community'
import { validateCommentContent } from '../utils/communityFormat'

interface UsePostCommentsOptions {
  postId: string | null
  /** Na mobile ładujemy dopiero po otwarciu arkusza; na desktopie panel jest zawsze otwarty. */
  enabled: boolean
  onCommentCountChange: (postId: string, delta: number) => void
  onCommentAdded?: (postId: string) => void
  onToast: (type: 'success' | 'error', message: string, retryAction?: () => Promise<void>) => void
}

interface CommentsState {
  postId: string | null
  loadedComments: PostComment[]
  appendedComments: PostComment[]
  nextCursor: string | null
  error: string | null
  loaded: boolean
  recentlyAddedId: string | null
}

const EMPTY_COMMENTS: PostComment[] = []

const EMPTY_COMMENTS_STATE: CommentsState = {
  postId: null,
  loadedComments: EMPTY_COMMENTS,
  appendedComments: EMPTY_COMMENTS,
  nextCursor: null,
  error: null,
  loaded: false,
  recentlyAddedId: null,
}

export interface AddCommentResult {
  ok: boolean
  fieldError?: string
}

export interface UsePostCommentsResult {
  loadedComments: PostComment[]
  /** Komentarze dodane lokalnie, gdy nie dociągnięto jeszcze wszystkich starszych stron (nextCursor !== null). */
  appendedComments: PostComment[]
  nextCursor: string | null
  loading: boolean
  loadingMore: boolean
  error: string | null
  loadMoreError: string | null
  submitting: boolean
  deletingCommentId: string | null
  recentlyAddedId: string | null
  retryLoad: () => void
  loadMore: () => Promise<void>
  addComment: (rawContent: string) => Promise<AddCommentResult>
  deleteComment: (commentId: string) => Promise<boolean>
}

function isAbortError(err: unknown): boolean {
  return err instanceof DOMException && err.name === 'AbortError'
}

/**
 * Hook zarządzający komentarzami dla wybranego wpisu (US04):
 * anuluje zaległe żądania przy zmianie wpisu (AbortController), obsługuje stronicowanie kursorem
 * z deduplikacją po id, walidację treści (US04 sc. 2) i usuwanie komentarzy.
 */
export function usePostComments({
  postId,
  enabled,
  onCommentCountChange,
  onCommentAdded,
  onToast,
}: UsePostCommentsOptions): UsePostCommentsResult {
  const [state, setState] = useState<CommentsState>(EMPTY_COMMENTS_STATE)
  const [loadMoreState, setLoadMoreState] = useState<{
    postId: string | null
    loading: boolean
    error: string | null
  }>({ postId: null, loading: false, error: null })
  const [submitting, setSubmitting] = useState(false)
  const [deletingCommentId, setDeletingCommentId] = useState<string | null>(null)

  const isCurrentPost = Boolean(postId) && state.postId === postId
  const loadedComments = isCurrentPost ? state.loadedComments : EMPTY_COMMENTS
  const appendedComments = isCurrentPost ? state.appendedComments : EMPTY_COMMENTS
  const nextCursor = isCurrentPost ? state.nextCursor : null
  const error = isCurrentPost ? state.error : null
  const recentlyAddedId = isCurrentPost ? state.recentlyAddedId : null
  const loading = Boolean(postId && enabled) && (!isCurrentPost || !state.loaded)
  const loadingMore = Boolean(postId) && loadMoreState.postId === postId && loadMoreState.loading
  const loadMoreError =
    Boolean(postId) && loadMoreState.postId === postId ? loadMoreState.error : null

  const postIdRef = useRef<string | null>(postId)
  const nextCursorRef = useRef<string | null>(nextCursor)
  const loadingMoreRef = useRef(false)
  const submittingRef = useRef(false)
  const initialControllerRef = useRef<AbortController | null>(null)
  const loadMoreControllerRef = useRef<AbortController | null>(null)

  useEffect(() => {
    postIdRef.current = postId
  }, [postId])

  useEffect(() => {
    nextCursorRef.current = nextCursor
  }, [nextCursor])

  const fetchFirstPage = useCallback((targetPostId: string): AbortController => {
    initialControllerRef.current?.abort()
    loadMoreControllerRef.current?.abort()
    loadMoreControllerRef.current = null
    loadingMoreRef.current = false

    const controller = new AbortController()
    initialControllerRef.current = controller

    void apiGetComments(targetPostId, {
      limit: COMMENTS_DEFAULT_LIMIT,
      signal: controller.signal,
    })
      .then((page) => {
        if (controller.signal.aborted) return
        setState({
          postId: targetPostId,
          loadedComments: page.items,
          appendedComments: [],
          nextCursor: page.nextCursor,
          error: null,
          loaded: true,
          recentlyAddedId: null,
        })
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted || isAbortError(err)) return
        const message = err instanceof ApiError ? err.message : 'Nie udało się wczytać komentarzy.'
        setState({
          postId: targetPostId,
          loadedComments: [],
          appendedComments: [],
          nextCursor: null,
          error: message,
          loaded: true,
          recentlyAddedId: null,
        })
      })

    return controller
  }, [])

  useEffect(() => {
    if (!postId || !enabled) {
      initialControllerRef.current?.abort()
      loadMoreControllerRef.current?.abort()
      return
    }

    const controller = fetchFirstPage(postId)
    return () => {
      controller.abort()
    }
  }, [postId, enabled, fetchFirstPage])

  const retryLoad = useCallback(() => {
    if (!postId || !enabled) return
    setState({
      postId,
      loadedComments: [],
      appendedComments: [],
      nextCursor: null,
      error: null,
      loaded: false,
      recentlyAddedId: null,
    })
    setLoadMoreState({ postId, loading: false, error: null })
    fetchFirstPage(postId)
  }, [postId, enabled, fetchFirstPage])

  const loadMore = useCallback(async () => {
    const currentPostId = postIdRef.current
    const cursor = nextCursorRef.current
    if (!currentPostId || !cursor || loadingMoreRef.current) return

    loadingMoreRef.current = true
    setLoadMoreState({ postId: currentPostId, loading: true, error: null })

    const controller = new AbortController()
    loadMoreControllerRef.current = controller

    try {
      const page = await apiGetComments(currentPostId, {
        limit: COMMENTS_DEFAULT_LIMIT,
        cursor,
        signal: controller.signal,
      })
      if (controller.signal.aborted || postIdRef.current !== currentPostId) return

      const incomingIds = new Set(page.items.map((item) => item.id))

      setState((prev) => {
        if (prev.postId !== currentPostId) return prev
        const seen = new Set(prev.loadedComments.map((item) => item.id))
        const fresh = page.items.filter((item) => !seen.has(item.id))
        return {
          ...prev,
          loadedComments:
            fresh.length > 0 ? [...prev.loadedComments, ...fresh] : prev.loadedComments,
          // Deduplikacja: jeśli wcześniej dopisany komentarz przyszedł ze strony serwera, zostaje tylko w loadedComments.
          appendedComments: prev.appendedComments.filter((item) => !incomingIds.has(item.id)),
          nextCursor: page.nextCursor,
        }
      })
      setLoadMoreState({ postId: currentPostId, loading: false, error: null })
    } catch (err: unknown) {
      if (controller.signal.aborted || isAbortError(err)) return
      const message =
        err instanceof ApiError ? err.message : 'Nie udało się wczytać kolejnych komentarzy.'
      setLoadMoreState({ postId: currentPostId, loading: false, error: message })
    } finally {
      if (loadMoreControllerRef.current === controller) {
        loadMoreControllerRef.current = null
      }
      if (!controller.signal.aborted) {
        loadingMoreRef.current = false
      }
    }
  }, [])

  const addComment = useCallback(
    async function runAddComment(rawContent: string): Promise<AddCommentResult> {
      const targetPostId = postIdRef.current
      if (!targetPostId || submittingRef.current) {
        return { ok: false }
      }

      const validationError = validateCommentContent(rawContent)
      if (validationError) {
        return { ok: false, fieldError: validationError }
      }

      const trimmed = rawContent.trim()
      submittingRef.current = true
      setSubmitting(true)

      try {
        const created = await apiAddComment(targetPostId, trimmed)
        onCommentCountChange(targetPostId, 1)
        onCommentAdded?.(targetPostId)

        if (postIdRef.current === targetPostId) {
          setState((prev) => {
            if (prev.postId !== targetPostId) return prev
            if (prev.nextCursor !== null) {
              return {
                ...prev,
                appendedComments: prev.appendedComments.some((item) => item.id === created.id)
                  ? prev.appendedComments
                  : [...prev.appendedComments, created],
                recentlyAddedId: created.id,
              }
            }
            return {
              ...prev,
              loadedComments: prev.loadedComments.some((item) => item.id === created.id)
                ? prev.loadedComments
                : [...prev.loadedComments, created],
              recentlyAddedId: created.id,
            }
          })
        }

        onToast('success', 'Komentarz dodany.')
        return { ok: true }
      } catch (err: unknown) {
        if (err instanceof ApiError && err.status === 400 && err.fields?.content) {
          return { ok: false, fieldError: err.fields.content }
        }
        const message =
          err instanceof ApiError
            ? err.message
            : 'Nie udało się wysłać komentarza. Spróbuj ponownie.'
        const canRetry = !(err instanceof ApiError) || err.status === 0 || err.status >= 500
        onToast(
          'error',
          message,
          canRetry
            ? async () => {
                await runAddComment(trimmed)
              }
            : undefined
        )
        return { ok: false }
      } finally {
        submittingRef.current = false
        setSubmitting(false)
      }
    },
    [onCommentAdded, onCommentCountChange, onToast]
  )

  const deleteComment = useCallback(
    async function runDeleteComment(commentId: string): Promise<boolean> {
      const targetPostId = postIdRef.current
      if (!targetPostId) return false

      setDeletingCommentId(commentId)
      try {
        await apiDeleteComment(targetPostId, commentId)
        onCommentCountChange(targetPostId, -1)

        if (postIdRef.current === targetPostId) {
          setState((prev) => {
            if (prev.postId !== targetPostId) return prev
            return {
              ...prev,
              loadedComments: prev.loadedComments.filter((item) => item.id !== commentId),
              appendedComments: prev.appendedComments.filter((item) => item.id !== commentId),
              recentlyAddedId: prev.recentlyAddedId === commentId ? null : prev.recentlyAddedId,
            }
          })
        }

        onToast('success', 'Komentarz usunięty.')
        return true
      } catch (err: unknown) {
        const message =
          err instanceof ApiError
            ? err.message
            : 'Nie udało się usunąć komentarza. Spróbuj ponownie.'
        const canRetry = !(err instanceof ApiError) || err.status === 0 || err.status >= 500
        onToast(
          'error',
          message,
          canRetry
            ? async () => {
                await runDeleteComment(commentId)
              }
            : undefined
        )
        return false
      } finally {
        setDeletingCommentId((current) => (current === commentId ? null : current))
      }
    },
    [onCommentCountChange, onToast]
  )

  return {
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
    retryLoad,
    loadMore,
    addComment,
    deleteComment,
  }
}
