import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { useNavigate, useSearchParams } from 'react-router'
import type { FeedFilter } from '../api/community'
import { CommentsPanel } from '../components/community/CommentsPanel'
import { CommentsSheetModal } from '../components/community/CommentsSheetModal'
import { CommunityToast } from '../components/community/CommunityToast'
import { FeedPostCard } from '../components/community/FeedPostCard'
import {
  FeedEmptyState,
  FeedLoadError,
  FeedLoadingSkeleton,
} from '../components/community/FeedStateViews'
import { Button, FilterChip, cn } from '../components/ui'
import { useAuth } from '../hooks/useAuth'
import { useCommunityFeed } from '../hooks/useCommunityFeed'
import { useSingleSlideSwipe } from '../hooks/useSingleSlideSwipe'
import { usePostComments } from '../hooks/usePostComments'
import { FEED_FILTER_TABS, parseFeedFilterParam } from '../utils/communityFormat'

function getIsDesktopViewport(): boolean {
  if (typeof window === 'undefined') return true
  return window.matchMedia('(min-width: 1024px)').matches
}

/**
 * Ekran Społeczności (US04, ADR-023):
 * - pełnoekranowy feed z scroll-snap i filtrami (Dla Ciebie, Podobne cele, Kamienie milowe, Poradniki),
 * - przełącznik wsparcia „Wspieram” (zablokowany na własnych wpisach),
 * - komentarze: prawa kolumna na desktopie (zsynchronizowana ze slajdem) i dolny arkusz na mobile.
 */
export function CommunityPage() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const filter = parseFeedFilterParam(searchParams.get('filter'))

  const [isDesktop, setIsDesktop] = useState(getIsDesktopViewport)
  const [activeSelection, setActiveSelection] = useState<{
    filter: FeedFilter
    postId: string | null
  }>({ filter, postId: null })
  const [mobileSheet, setMobileSheet] = useState<{ filter: FeedFilter; open: boolean }>({
    filter,
    open: false,
  })
  const [draftsByPostId, setDraftsByPostId] = useState<Record<string, string>>({})
  const [fieldErrorState, setFieldErrorState] = useState<{
    postId: string
    message: string
  } | null>(null)

  const feedContainerRef = useRef<HTMLDivElement | null>(null)
  const desktopInputRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    const media = window.matchMedia('(min-width: 1024px)')
    const onChange = () => setIsDesktop(media.matches)
    onChange()
    media.addEventListener('change', onChange)
    return () => media.removeEventListener('change', onChange)
  }, [])

  const {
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
  } = useCommunityFeed(filter)

  const selectedPostId = activeSelection.filter === filter ? activeSelection.postId : null
  const mobileCommentsOpen = mobileSheet.filter === filter && mobileSheet.open

  const activePost = useMemo(
    () => posts.find((item) => item.id === selectedPostId) ?? posts[0] ?? null,
    [posts, selectedPostId]
  )
  const resolvedActivePostId = activePost?.id ?? null

  const fieldError =
    resolvedActivePostId && fieldErrorState?.postId === resolvedActivePostId
      ? fieldErrorState.message
      : null

  const handleCommentAdded = useCallback((targetPostId: string) => {
    setDraftsByPostId((prev) => {
      if (!(targetPostId in prev)) return prev
      const next = { ...prev }
      delete next[targetPostId]
      return next
    })
  }, [])

  const commentsEnabled = Boolean(resolvedActivePostId) && (isDesktop || mobileCommentsOpen)
  const comments = usePostComments({
    postId: resolvedActivePostId,
    enabled: commentsEnabled,
    onCommentCountChange: adjustCommentCount,
    onCommentAdded: handleCommentAdded,
    onToast: showToast,
  })

  // Śledzenie aktualnie widocznego slajdu (próg >= 0.6 zapobiega migotaniu przy przewijaniu).
  useEffect(() => {
    const container = feedContainerRef.current
    if (!container || posts.length === 0) return

    const observer = new IntersectionObserver(
      (entries) => {
        let bestId: string | null = null
        let bestRatio = 0

        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio >= 0.6) {
            const id = (entry.target as HTMLElement).dataset.postId ?? null
            if (id && entry.intersectionRatio > bestRatio) {
              bestRatio = entry.intersectionRatio
              bestId = id
            }
          }
        }

        if (bestId) {
          setActiveSelection({ filter, postId: bestId })
        }
      },
      { root: container, threshold: [0.6] }
    )

    const slides = container.querySelectorAll<HTMLElement>('[data-post-id]')
    slides.forEach((slide) => observer.observe(slide))

    return () => {
      observer.disconnect()
    }
  }, [filter, posts])

  // Automatyczne dociąganie kolejnej strony kursorem, gdy zbliżamy się do końca załadowanych wpisów.
  useEffect(() => {
    if (!resolvedActivePostId || !nextCursor || loading || loadingMore || loadMoreError) return
    const activeIndex = posts.findIndex((item) => item.id === resolvedActivePostId)
    if (activeIndex >= 0 && activeIndex >= posts.length - 3) {
      void loadMore()
    }
  }, [resolvedActivePostId, posts, nextCursor, loading, loadingMore, loadMoreError, loadMore])

  const handleSelectFilter = useCallback(
    (next: FeedFilter) => {
      setSearchParams(
        (prev) => {
          const updated = new URLSearchParams(prev)
          if (next === 'all') {
            updated.delete('filter')
          } else {
            updated.set('filter', next)
          }
          return updated
        },
        { replace: true }
      )
    },
    [setSearchParams]
  )

  const handleOpenComments = useCallback(
    (postId: string) => {
      setActiveSelection({ filter, postId })
      if (isDesktop) {
        window.requestAnimationFrame(() => {
          desktopInputRef.current?.focus()
        })
      } else {
        setMobileSheet({ filter, open: true })
      }
    },
    [filter, isDesktop]
  )

  const currentDraft = resolvedActivePostId ? (draftsByPostId[resolvedActivePostId] ?? '') : ''

  const handleDraftChange = useCallback(
    (value: string) => {
      if (!resolvedActivePostId) return
      setDraftsByPostId((prev) => ({ ...prev, [resolvedActivePostId]: value }))
      if (fieldErrorState?.postId === resolvedActivePostId) {
        setFieldErrorState(null)
      }
    },
    [resolvedActivePostId, fieldErrorState]
  )

  const handleSubmitComment = useCallback(async () => {
    if (!resolvedActivePostId) return
    const result = await comments.addComment(currentDraft)
    if (!result.ok && result.fieldError) {
      setFieldErrorState({ postId: resolvedActivePostId, message: result.fieldError })
    } else if (result.ok) {
      setFieldErrorState(null)
    }
  }, [comments, currentDraft, resolvedActivePostId])

  const hasPosts = !loading && !loadFailed && posts.length > 0
  useSingleSlideSwipe(feedContainerRef, hasPosts ? filter : null)
  const currentUserAlias = user?.alias ?? ''

  return (
    <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden bg-bg lg:flex-row">
      {/* Nagłówek mobile z filtrami: nakładany na feed przy wpisach, w przepływie przy stanach pustych/błędu */}
      <header
        className={cn(
          'flex flex-col gap-2.5 px-4 pt-4 pb-2 lg:hidden',
          hasPosts
            ? 'pointer-events-none absolute inset-x-0 top-0 z-20 bg-linear-to-b from-bg via-bg/85 to-transparent'
            : 'shrink-0 bg-bg'
        )}
      >
        <div className="pointer-events-auto flex items-center justify-between">
          <h1 className="m-0 font-display text-title font-bold text-text">Społeczność</h1>
        </div>
        <div
          role="tablist"
          aria-label="Filtr feedu"
          className="scrollbar-none pointer-events-auto flex gap-1.5 overflow-x-auto pb-1"
        >
          {FEED_FILTER_TABS.map((tab) => (
            <FilterChip
              key={tab.id}
              selected={tab.id === filter}
              onClick={() => handleSelectFilter(tab.id)}
            >
              {tab.label}
            </FilterChip>
          ))}
        </div>
      </header>

      <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        {loading ? (
          <FeedLoadingSkeleton />
        ) : loadFailed ? (
          <FeedLoadError onRetry={refresh} retrying={loading} />
        ) : posts.length === 0 ? (
          <FeedEmptyState
            filter={filter}
            onShowAll={() => handleSelectFilter('all')}
            onGoToGoals={() => navigate('/cele')}
          />
        ) : (
          <div
            key={filter}
            ref={feedContainerRef}
            aria-label="Feed Społeczności"
            className="scrollbar-none @container-size flex min-h-0 flex-1 snap-y snap-mandatory flex-col overflow-y-auto"
          >
            {posts.map((post) => (
              <FeedPostCard
                key={post.id}
                post={post}
                isActive={post.id === resolvedActivePostId}
                supportPending={pendingSupportIds.has(post.id)}
                onToggleSupport={(id) => void toggleSupport(id)}
                onOpenComments={handleOpenComments}
              />
            ))}

            {(loadingMore || loadMoreError) && (
              <div className="flex shrink-0 flex-col items-center justify-center gap-3 px-6 py-8 text-center">
                {loadingMore ? (
                  <output
                    aria-live="polite"
                    className="flex items-center gap-2 text-small text-muted"
                  >
                    <Loader2 size={16} className="animate-spin text-accent" aria-hidden="true" />
                    <span>Wczytywanie kolejnych wpisów…</span>
                  </output>
                ) : (
                  <>
                    <p role="alert" className="m-0 text-small text-danger">
                      {loadMoreError}
                    </p>
                    <Button variant="secondary" size="sm" onClick={() => void loadMore()}>
                      Spróbuj ponownie
                    </Button>
                  </>
                )}
              </div>
            )}
          </div>
        )}
      </main>

      {hasPosts && (
        <aside
          aria-label="Komentarze"
          className="hidden lg:flex lg:h-full lg:w-80 lg:shrink-0 lg:flex-col lg:border-l lg:border-border lg:bg-bg lg:px-6 lg:py-8"
        >
          <CommentsPanel
            post={activePost}
            currentUserAlias={currentUserAlias}
            loadedComments={comments.loadedComments}
            appendedComments={comments.appendedComments}
            nextCursor={comments.nextCursor}
            loading={comments.loading}
            loadingMore={comments.loadingMore}
            error={comments.error}
            loadMoreError={comments.loadMoreError}
            submitting={comments.submitting}
            deletingCommentId={comments.deletingCommentId}
            recentlyAddedId={comments.recentlyAddedId}
            draft={currentDraft}
            fieldError={fieldError}
            inputId="sg-comment-desktop"
            inputRef={desktopInputRef}
            onDraftChange={handleDraftChange}
            onSubmit={handleSubmitComment}
            onDelete={comments.deleteComment}
            onLoadMore={comments.loadMore}
            onRetryLoad={comments.retryLoad}
          />
        </aside>
      )}

      <CommentsSheetModal
        isOpen={!isDesktop && mobileCommentsOpen && Boolean(activePost)}
        post={activePost}
        currentUserAlias={currentUserAlias}
        loadedComments={comments.loadedComments}
        appendedComments={comments.appendedComments}
        nextCursor={comments.nextCursor}
        loading={comments.loading}
        loadingMore={comments.loadingMore}
        error={comments.error}
        loadMoreError={comments.loadMoreError}
        submitting={comments.submitting}
        deletingCommentId={comments.deletingCommentId}
        recentlyAddedId={comments.recentlyAddedId}
        draft={currentDraft}
        fieldError={fieldError}
        onClose={() => setMobileSheet({ filter, open: false })}
        onDraftChange={handleDraftChange}
        onSubmit={handleSubmitComment}
        onDelete={comments.deleteComment}
        onLoadMore={comments.loadMore}
        onRetryLoad={comments.retryLoad}
      />

      <CommunityToast
        toast={toast}
        preferTop={!isDesktop && mobileCommentsOpen}
        onDismiss={dismissToast}
      />
    </div>
  )
}
