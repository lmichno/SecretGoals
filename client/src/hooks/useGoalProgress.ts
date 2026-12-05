import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ApiError } from '../api/client'
import { apiGetGoal, type Goal } from '../api/goals'
import {
  apiAddProgress,
  apiDeleteProgress,
  apiGetProgressHistory,
  type AddProgressInput,
  type AddProgressResponse,
  type EntryKind,
  type ProgressEntry,
  type ProgressEvent,
} from '../api/progress'
import { formatPln, getTodayDay, getWeekStartDay, pluralDays } from '../utils/progressFormat'

export interface ProgressToastState {
  id: number
  type: 'success' | 'error'
  message: string
  undoEntryId?: string
  goalId?: string
  retryInput?: AddProgressInput
}

export interface SubmitProgressOptions {
  goalIdOverride?: string
  /** Nazwy pól z błędami walidacji 400, które formularz wywołujący sam wyświetla pod polami. */
  handledFields?: readonly string[]
}

export interface CelebrationState {
  event: ProgressEvent
  goal: Goal
  entryId: string
  /** Wstępna treść pola „Pochwal się” (jeśli wpis miał udostępnioną notatkę). */
  initialShareText: string
}

export type SubmitProgressResult =
  { ok: true; response: AddProgressResponse } | { ok: false; error: unknown }

interface HistoryState {
  goalId: string | null
  items: ProgressEntry[]
  nextCursor: string | null
  error: string | null
  loaded: boolean
}

const EMPTY_HISTORY: HistoryState = {
  goalId: null,
  items: [],
  nextCursor: null,
  error: null,
  loaded: false,
}

const SUCCESS_TOAST_MS = 7000

function insertEntryDesc(items: ProgressEntry[], entry: ProgressEntry): ProgressEntry[] {
  const filtered = items.filter((e) => e.id !== entry.id)
  const idx = filtered.findIndex(
    (e) =>
      entry.day > e.day ||
      (entry.day === e.day &&
        (entry.createdAt > e.createdAt || (entry.createdAt === e.createdAt && entry.id > e.id)))
  )
  if (idx === -1) return [...filtered, entry]
  return [...filtered.slice(0, idx), entry, ...filtered.slice(idx)]
}

function buildSuccessMessage(entry: ProgressEntry, goal: Goal): string {
  switch (entry.kind) {
    case 'done': {
      const streak = goal.stats.currentStreak ?? 0
      return streak > 0 ? `Zapisano. Seria: ${pluralDays(streak)} z rzędu.` : 'Dzień zapisany.'
    }
    case 'slip':
      return 'Zapisano potknięcie.'
    case 'deposit':
      return `Zapisano wpłatę ${formatPln(entry.value)}.`
    case 'session': {
      const count = goal.stats.thisWeekCount ?? 0
      const target = goal.targetValue ?? 1
      return `Zapisano. W tym tygodniu: ${count}/${target}.`
    }
  }
}

export interface UseGoalProgressResult {
  entries: ProgressEntry[]
  nextCursor: string | null
  historyLoading: boolean
  historyLoadingMore: boolean
  historyError: string | null
  submitting: boolean
  deletingEntryId: string | null
  /** Rodzaj dzisiejszego wpisu (rozróżnia done i slip dla daily_streak). */
  todayEntryKind: EntryKind | null
  /** Id najnowszego wpisu treningowego w bieżącym tygodniu (dla przycisku „−”). */
  latestThisWeekSessionId: string | null
  toast: ProgressToastState | null
  celebration: CelebrationState | null
  submitProgress: (
    input: AddProgressInput,
    options?: SubmitProgressOptions
  ) => Promise<SubmitProgressResult>
  deleteEntry: (entryId: string, goalIdOverride?: string) => Promise<boolean>
  undoToastEntry: () => Promise<void>
  retryToastAction: () => Promise<void>
  showNotice: (message: string) => void
  dismissToast: () => void
  closeCelebration: () => void
  loadMoreHistory: () => Promise<void>
  refreshHistory: () => Promise<void>
}

export function useGoalProgress(
  goal: Goal | null,
  onGoalUpdated: (goal: Goal) => void,
  today: string = getTodayDay()
): UseGoalProgressResult {
  const goalId = goal?.id ?? null

  const [history, setHistory] = useState<HistoryState>(EMPTY_HISTORY)
  const [historyLoadingMore, setHistoryLoadingMore] = useState(false)

  const [submitting, setSubmitting] = useState(false)
  const [deletingEntryId, setDeletingEntryId] = useState<string | null>(null)

  const [toast, setToast] = useState<ProgressToastState | null>(null)
  const [celebration, setCelebration] = useState<CelebrationState | null>(null)

  const toastSeq = useRef(0)
  const submittingRef = useRef(false)
  const activeGoalIdRef = useRef<string | null>(goalId)

  useEffect(() => {
    activeGoalIdRef.current = goalId
  }, [goalId])

  const showToast = useCallback((next: Omit<ProgressToastState, 'id'>) => {
    toastSeq.current += 1
    setToast({ ...next, id: toastSeq.current })
  }, [])

  const dismissToast = useCallback(() => {
    setToast(null)
  }, [])

  const showNotice = useCallback(
    (message: string) => {
      showToast({ type: 'success', message })
    },
    [showToast]
  )

  const closeCelebration = useCallback(() => {
    setCelebration(null)
  }, [])

  useEffect(() => {
    if (!toast || toast.type !== 'success') return
    const timer = window.setTimeout(() => {
      setToast((current) => (current?.id === toast.id ? null : current))
    }, SUCCESS_TOAST_MS)
    return () => window.clearTimeout(timer)
  }, [toast])

  useEffect(() => {
    if (!goalId) return
    let active = true
    apiGetProgressHistory(goalId)
      .then((page) => {
        if (!active) return
        setHistory({
          goalId,
          items: page.items,
          nextCursor: page.nextCursor,
          error: null,
          loaded: true,
        })
      })
      .catch((err: unknown) => {
        if (!active) return
        const message =
          err instanceof ApiError && err.message
            ? err.message
            : 'Nie udało się wczytać historii wpisów.'
        setHistory({
          goalId,
          items: [],
          nextCursor: null,
          error: message,
          loaded: true,
        })
      })
    return () => {
      active = false
    }
  }, [goalId])

  const refreshHistory = useCallback(async () => {
    if (!goalId) return
    setHistory({ goalId, items: [], nextCursor: null, error: null, loaded: false })
    try {
      const page = await apiGetProgressHistory(goalId)
      if (activeGoalIdRef.current !== goalId) return
      setHistory({
        goalId,
        items: page.items,
        nextCursor: page.nextCursor,
        error: null,
        loaded: true,
      })
    } catch (err: unknown) {
      if (activeGoalIdRef.current !== goalId) return
      const message =
        err instanceof ApiError && err.message
          ? err.message
          : 'Nie udało się wczytać historii wpisów.'
      setHistory({
        goalId,
        items: [],
        nextCursor: null,
        error: message,
        loaded: true,
      })
    }
  }, [goalId])

  const isCurrentHistory = goalId !== null && history.goalId === goalId
  const entries = useMemo(
    () => (isCurrentHistory ? history.items : []),
    [isCurrentHistory, history.items]
  )
  const nextCursor = isCurrentHistory ? history.nextCursor : null
  const historyError = isCurrentHistory ? history.error : null
  const historyLoading = goalId !== null && (!isCurrentHistory || !history.loaded)

  const loadMoreHistory = useCallback(async () => {
    if (!goalId || !nextCursor || historyLoadingMore) return
    setHistoryLoadingMore(true)
    try {
      const page = await apiGetProgressHistory(goalId, nextCursor)
      if (activeGoalIdRef.current !== goalId) return
      setHistory((prev) => {
        if (prev.goalId !== goalId) return prev
        const seen = new Set(prev.items.map((e) => e.id))
        const appended = page.items.filter((e) => !seen.has(e.id))
        return {
          ...prev,
          items: [...prev.items, ...appended],
          nextCursor: page.nextCursor,
        }
      })
    } catch (err: unknown) {
      if (activeGoalIdRef.current !== goalId) return
      const message =
        err instanceof ApiError && err.message
          ? err.message
          : 'Nie udało się wczytać starszych wpisów.'
      showToast({ type: 'error', message })
    } finally {
      if (activeGoalIdRef.current === goalId) setHistoryLoadingMore(false)
    }
  }, [goalId, nextCursor, historyLoadingMore, showToast])

  const submitProgress = useCallback(
    async (
      input: AddProgressInput,
      options?: SubmitProgressOptions
    ): Promise<SubmitProgressResult> => {
      const targetGoalId = options?.goalIdOverride ?? goalId
      if (!targetGoalId || submittingRef.current) {
        return { ok: false, error: new Error('Operacja w toku') }
      }
      submittingRef.current = true
      setSubmitting(true)
      try {
        const response = await apiAddProgress(targetGoalId, input)
        onGoalUpdated(response.goal)

        if (activeGoalIdRef.current === targetGoalId) {
          setHistory((prev) => {
            if (prev.goalId !== targetGoalId) {
              return {
                goalId: targetGoalId,
                items: [response.entry],
                nextCursor: null,
                error: null,
                loaded: true,
              }
            }
            return {
              ...prev,
              items: insertEntryDesc(prev.items, response.entry),
            }
          })
        }

        showToast({
          type: 'success',
          message: buildSuccessMessage(response.entry, response.goal),
          undoEntryId: response.entry.id,
          goalId: targetGoalId,
        })

        if (response.events.length > 0) {
          // Jedno świętowanie na zapis: ukończenie ma priorytet, w przeciwnym razie najwyższy próg.
          const primaryEvent =
            response.events.find((e) => e.kind === 'completed') ??
            response.events[response.events.length - 1]
          if (primaryEvent) {
            const initialShareText =
              response.entry.isShared && response.entry.note ? response.entry.note : ''
            setCelebration({
              event: primaryEvent,
              goal: response.goal,
              entryId: response.entry.id,
              initialShareText,
            })
          }
        }

        return { ok: true, response }
      } catch (err: unknown) {
        if (err instanceof ApiError) {
          if (err.status === 409) {
            showToast({ type: 'error', message: err.message })
          } else if (err.status === 400) {
            const handled = new Set(options?.handledFields ?? [])
            const fieldEntries = err.fields ? Object.entries(err.fields) : []
            const unhandledMessages = fieldEntries
              .filter(([field]) => !handled.has(field))
              .map(([, msg]) => msg)

            if (unhandledMessages.length > 0 || fieldEntries.length === 0) {
              const message =
                unhandledMessages[0] ?? (err.message || 'Nie udało się zapisać postępu.')
              showToast({ type: 'error', message })
              void apiGetGoal(targetGoalId)
                .then((freshGoal) => onGoalUpdated(freshGoal))
                .catch(() => {})
            }
          } else if (err.status === 0 || err.status >= 500) {
            showToast({
              type: 'error',
              message: 'Nie udało się zapisać postępu.',
              goalId: targetGoalId,
              retryInput: input,
            })
          } else if (err.status !== 401) {
            showToast({ type: 'error', message: err.message })
          }
        } else {
          showToast({
            type: 'error',
            message: 'Nie udało się zapisać postępu.',
            goalId: targetGoalId,
            retryInput: input,
          })
        }
        return { ok: false, error: err }
      } finally {
        submittingRef.current = false
        setSubmitting(false)
      }
    },
    [goalId, onGoalUpdated, showToast]
  )

  const deleteEntry = useCallback(
    async (entryId: string, goalIdOverride?: string): Promise<boolean> => {
      const targetGoalId = goalIdOverride ?? goalId
      if (!targetGoalId || submittingRef.current) return false
      submittingRef.current = true
      setSubmitting(true)
      setDeletingEntryId(entryId)
      try {
        const response = await apiDeleteProgress(targetGoalId, entryId)
        onGoalUpdated(response.goal)
        if (activeGoalIdRef.current === targetGoalId) {
          setHistory((prev) =>
            prev.goalId === targetGoalId
              ? { ...prev, items: prev.items.filter((e) => e.id !== entryId) }
              : prev
          )
        }
        setCelebration((current) => (current?.entryId === entryId ? null : current))
        showToast({ type: 'success', message: 'Usunięto wpis.' })
        return true
      } catch (err: unknown) {
        const message =
          err instanceof ApiError && err.message ? err.message : 'Nie udało się usunąć wpisu.'
        showToast({ type: 'error', message })
        return false
      } finally {
        submittingRef.current = false
        setSubmitting(false)
        setDeletingEntryId(null)
      }
    },
    [goalId, onGoalUpdated, showToast]
  )

  const undoToastEntry = useCallback(async () => {
    if (!toast?.undoEntryId || !toast.goalId) return
    await deleteEntry(toast.undoEntryId, toast.goalId)
  }, [toast, deleteEntry])

  const retryToastAction = useCallback(async () => {
    if (!toast?.retryInput || !toast.goalId) return
    await submitProgress(toast.retryInput, { goalIdOverride: toast.goalId })
  }, [toast, submitProgress])

  const todayEntryKind = useMemo<EntryKind | null>(() => {
    const match = entries.find((e) => e.day === today)
    return match ? match.kind : null
  }, [entries, today])

  const latestThisWeekSessionId = useMemo<string | null>(() => {
    const monday = getWeekStartDay(today)
    const match = entries.find((e) => e.kind === 'session' && e.day >= monday)
    return match ? match.id : null
  }, [entries, today])

  return {
    entries,
    nextCursor,
    historyLoading,
    historyLoadingMore,
    historyError,
    submitting,
    deletingEntryId,
    todayEntryKind,
    latestThisWeekSessionId,
    toast,
    celebration,
    submitProgress,
    deleteEntry,
    undoToastEntry,
    retryToastAction,
    showNotice,
    dismissToast,
    closeCelebration,
    loadMoreHistory,
    refreshHistory,
  }
}
