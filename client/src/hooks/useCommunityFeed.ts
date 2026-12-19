import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError } from '../api/client'
import {
  FEED_DEFAULT_LIMIT,
  apiAddSupport,
  apiGetFeed,
  apiRemoveSupport,
  type FeedFilter,
  type FeedPost,
} from '../api/community'

const SUCCESS_TOAST_DURATION_MS = 4000

export interface CommunityToastState {
  id: number
  type: 'success' | 'error'
  message: string
  retryAction?: () => Promise<void>
}

interface FeedState {
  filter: FeedFilter | null
  items: FeedPost[]
  nextCursor: string | null
  loadFailed: boolean
  loaded: boolean
}

const EMPTY_POSTS: FeedPost[] = []

const INITIAL_FEED_STATE: FeedState = {
  filter: null,
  items: EMPTY_POSTS,
  nextCursor: null,
  loadFailed: false,
  loaded: false,
}

export interface UseCommunityFeedResult {
  posts: FeedPost[]
  nextCursor: string | null
  loading: boolean
  loadingMore: boolean
  loadFailed: boolean
  loadMoreError: string | null
  pendingSupportIds: ReadonlySet<string>
  toast: CommunityToastState | null
  refresh: () => void
  loadMore: () => Promise<void>
  toggleSupport: (postId: string, desiredState?: boolean) => Promise<void>
  adjustCommentCount: (postId: string, delta: number) => void
  showToast: (type: 'success' | 'error', message: string, retryAction?: () => Promise<void>) => void
  dismissToast: () => void
}

function isAbortError(err: unknown): boolean {
  return err instanceof DOMException && err.name === 'AbortError'
}

/**
 * Hook zarządzający feedem Społeczności (US04, ADR-023):
 * pobiera strony wpisów z anulowaniem żądań przy zmianie filtra, obsługuje optymistyczne
 * „Wspieram” z rollbackiem i ponowieniem oraz synchronizuje liczniki komentarzy.
 */
export function useCommunityFeed(filter: FeedFilter): UseCommunityFeedResult {
  const [feedState, setFeedState] = useState<FeedState>(INITIAL_FEED_STATE)
  const [loadingMoreState, setLoadingMoreState] = useState<{
    filter: FeedFilter
    loading: boolean
    error: string | null
  }>({ filter, loading: false, error: null })
  const [pendingSupportIds, setPendingSupportIds] = useState<Set<string>>(() => new Set())
  const [toast, setToast] = useState<CommunityToastState | null>(null)

  const isCurrentFilter = feedState.filter === filter
  const posts = isCurrentFilter ? feedState.items : EMPTY_POSTS
  const nextCursor = isCurrentFilter ? feedState.nextCursor : null
  const loadFailed = isCurrentFilter ? feedState.loadFailed : false
  const loading = !isCurrentFilter || !feedState.loaded
  const loadingMore = loadingMoreState.filter === filter ? loadingMoreState.loading : false
  const loadMoreError = loadingMoreState.filter === filter ? loadingMoreState.error : null

  const postsRef = useRef<FeedPost[]>(posts)
  const nextCursorRef = useRef<string | null>(nextCursor)
  const loadingMoreRef = useRef(false)
  const pendingSupportRef = useRef<Set<string>>(new Set())
  const feedControllerRef = useRef<AbortController | null>(null)
  const loadMoreControllerRef = useRef<AbortController | null>(null)
  const toastIdRef = useRef(0)
  const toastTimerRef = useRef<number | null>(null)

  useEffect(() => {
    postsRef.current = posts
  }, [posts])

  useEffect(() => {
    nextCursorRef.current = nextCursor
  }, [nextCursor])

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current)
      toastTimerRef.current = null
    }
    setToast(null)
  }, [])

  const showToast = useCallback(
    (type: 'success' | 'error', message: string, retryAction?: () => Promise<void>) => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current)
        toastTimerRef.current = null
      }
      toastIdRef.current += 1
      const id = toastIdRef.current
      setToast({ id, type, message, retryAction })

      if (type === 'success') {
        toastTimerRef.current = window.setTimeout(() => {
          setToast((current) => (current?.id === id ? null : current))
          toastTimerRef.current = null
        }, SUCCESS_TOAST_DURATION_MS)
      }
    },
    []
  )

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current)
      }
    }
  }, [])

  const fetchFirstPage = useCallback((targetFilter: FeedFilter): AbortController => {
    feedControllerRef.current?.abort()
    loadMoreControllerRef.current?.abort()
    loadMoreControllerRef.current = null
    loadingMoreRef.current = false

    const controller = new AbortController()
    feedControllerRef.current = controller

    void apiGetFeed({
      filter: targetFilter,
      limit: FEED_DEFAULT_LIMIT,
      signal: controller.signal,
    })
      .then((page) => {
        if (controller.signal.aborted) return
        setFeedState({
          filter: targetFilter,
          items: page.items,
          nextCursor: page.nextCursor,
          loadFailed: false,
          loaded: true,
        })
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted || isAbortError(err)) return
        console.error('Błąd podczas pobierania feedu Społeczności:', err)
        setFeedState({
          filter: targetFilter,
          items: [],
          nextCursor: null,
          loadFailed: true,
          loaded: true,
        })
      })

    return controller
  }, [])

  useEffect(() => {
    const controller = fetchFirstPage(filter)
    return () => {
      controller.abort()
    }
  }, [filter, fetchFirstPage])

  const refresh = useCallback(() => {
    setFeedState({
      filter,
      items: [],
      nextCursor: null,
      loadFailed: false,
      loaded: false,
    })
    setLoadingMoreState({ filter, loading: false, error: null })
    fetchFirstPage(filter)
  }, [filter, fetchFirstPage])

  const loadMore = useCallback(async () => {
    const cursor = nextCursorRef.current
    if (!cursor || loadingMoreRef.current) return

    loadingMoreRef.current = true
    setLoadingMoreState({ filter, loading: true, error: null })

    const controller = new AbortController()
    loadMoreControllerRef.current = controller

    try {
      const page = await apiGetFeed({
        filter,
        limit: FEED_DEFAULT_LIMIT,
        cursor,
        signal: controller.signal,
      })
      if (controller.signal.aborted) return

      setFeedState((prev) => {
        if (prev.filter !== filter) return prev
        const seen = new Set(prev.items.map((item) => item.id))
        const fresh = page.items.filter((item) => !seen.has(item.id))
        return {
          ...prev,
          items: fresh.length > 0 ? [...prev.items, ...fresh] : prev.items,
          nextCursor: page.nextCursor,
        }
      })
      setLoadingMoreState({ filter, loading: false, error: null })
    } catch (err: unknown) {
      if (controller.signal.aborted || isAbortError(err)) return
      const message =
        err instanceof ApiError ? err.message : 'Nie udało się wczytać kolejnych wpisów.'
      setLoadingMoreState({ filter, loading: false, error: message })
    } finally {
      if (loadMoreControllerRef.current === controller) {
        loadMoreControllerRef.current = null
      }
      if (!controller.signal.aborted) {
        loadingMoreRef.current = false
      }
    }
  }, [filter])

  const toggleSupport = useCallback(
    async function runToggleSupport(postId: string, desiredState?: boolean): Promise<void> {
      const target = postsRef.current.find((item) => item.id === postId)
      if (!target || target.isMine || pendingSupportRef.current.has(postId)) {
        return
      }

      const prevSupported = target.supportedByMe
      const prevCount = target.supportCount
      const nextSupported = desiredState ?? !prevSupported
      const optimisticDelta = nextSupported === prevSupported ? 0 : nextSupported ? 1 : -1

      pendingSupportRef.current.add(postId)
      setPendingSupportIds(new Set(pendingSupportRef.current))

      setFeedState((prev) => ({
        ...prev,
        items: prev.items.map((item) =>
          item.id === postId
            ? {
                ...item,
                supportedByMe: nextSupported,
                supportCount: Math.max(0, prevCount + optimisticDelta),
              }
            : item
        ),
      }))

      try {
        const updated = nextSupported ? await apiAddSupport(postId) : await apiRemoveSupport(postId)

        setFeedState((prev) => ({
          ...prev,
          items: prev.items.map((item) =>
            item.id === postId
              ? {
                  ...item,
                  supportCount: updated.supportCount,
                  supportedByMe: updated.supportedByMe,
                }
              : item
          ),
        }))
      } catch (err: unknown) {
        setFeedState((prev) => ({
          ...prev,
          items: prev.items.map((item) =>
            item.id === postId
              ? {
                  ...item,
                  supportedByMe: prevSupported,
                  supportCount: prevCount,
                }
              : item
          ),
        }))

        const message =
          err instanceof ApiError
            ? err.message
            : 'Nie udało się zaktualizować wsparcia. Spróbuj ponownie.'
        const canRetry = !(err instanceof ApiError) || err.status === 0 || err.status >= 500
        showToast(
          'error',
          message,
          canRetry ? () => runToggleSupport(postId, nextSupported) : undefined
        )
      } finally {
        pendingSupportRef.current.delete(postId)
        setPendingSupportIds(new Set(pendingSupportRef.current))
      }
    },
    [showToast]
  )

  const adjustCommentCount = useCallback((postId: string, delta: number) => {
    setFeedState((prev) => ({
      ...prev,
      items: prev.items.map((item) =>
        item.id === postId
          ? { ...item, commentCount: Math.max(0, item.commentCount + delta) }
          : item
      ),
    }))
  }, [])

  return {
    posts,
    nextCursor,
    loading,
    loadingMore,
    loadFailed,
    loadMoreError,
    pendingSupportIds,
    toast,
    refresh,
    loadMore,
    toggleSupport,
    adjustCommentCount,
    showToast,
    dismissToast,
  }
}
