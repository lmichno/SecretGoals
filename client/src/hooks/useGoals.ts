import { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import { apiGetGoals, type Goal } from '../api/goals'
import { getTodayDay } from '../utils/progressFormat'

const DAY_CHECK_INTERVAL_MS = 60_000

export interface UseGoalsResult {
  goals: Goal[]
  selectedGoal: Goal | null
  selectedGoalId: string | null
  /** Bieżący dzień (YYYY-MM-DD, Europe/Warsaw), aktualizowany automatycznie po północy. */
  today: string
  loading: boolean
  /** true, gdy GET /api/goals się nie udał (stan S-cele-blad). */
  loadFailed: boolean
  setSelectedGoalId: (id: string) => void
  handleGoalCreated: (newGoal: Goal) => void
  handleGoalUpdated: (updatedGoal: Goal) => void
  handleGoalArchived: (goalId: string) => void
  refreshGoals: () => Promise<void>
}

/**
 * Hook zarządzający listą celów użytkownika (US02).
 * Pobiera cele z GET /api/goals i pozwala wybrać aktywny cel.
 * 401 obsługuje AuthProvider (powrót do logowania), więc tutaj go nie rozróżniamy.
 */
export function useGoals(): UseGoalsResult {
  const [goals, setGoals] = useState<Goal[]>([])
  const [selectedGoalId, setSelectedGoalId] = useState<string | null>(null)
  const [today, setToday] = useState<string>(getTodayDay)
  const [loading, setLoading] = useState(true)
  const [loadFailed, setLoadFailed] = useState(false)

  const lastDayRef = useRef<string>(today)

  /** Pobiera listę; stany ładowania ustawia wywołujący (stan początkowy albo refreshGoals). */
  const fetchGoals = useCallback(
    (isActive: () => boolean) =>
      apiGetGoals()
        .then((data) => {
          if (!isActive()) return
          const currentDay = getTodayDay()
          lastDayRef.current = currentDay
          setToday(currentDay)
          setLoadFailed(false)
          setGoals(data)
          setSelectedGoalId((prev) =>
            prev && data.some((g) => g.id === prev) ? prev : (data[0]?.id ?? null)
          )
        })
        .catch((err: unknown) => {
          if (!isActive()) return
          console.error('Błąd podczas pobierania celów:', err)
          setLoadFailed(true)
        })
        .finally(() => {
          if (isActive()) setLoading(false)
        }),
    []
  )

  useEffect(() => {
    let active = true
    void fetchGoals(() => active)
    return () => {
      active = false
    }
  }, [fetchGoals])

  /**
   * Wykrywa zmianę daty po północy (np. powrót do otwartej karty następnego dnia)
   * i automatycznie odświeża cele oraz statystyki zależne od bieżącego dnia.
   */
  useEffect(() => {
    let active = true
    let refreshingForDayChange = false

    const checkDayChange = () => {
      if (document.visibilityState === 'hidden') return
      const currentDay = getTodayDay()
      if (currentDay === lastDayRef.current || refreshingForDayChange) return

      refreshingForDayChange = true
      setToday(currentDay)
      void apiGetGoals()
        .then((data) => {
          if (!active) return
          lastDayRef.current = currentDay
          setLoadFailed(false)
          setGoals(data)
          setSelectedGoalId((prev) =>
            prev && data.some((g) => g.id === prev) ? prev : (data[0]?.id ?? null)
          )
        })
        .catch((err: unknown) => {
          if (!active) return
          console.error('Błąd podczas odświeżania celów po zmianie dnia:', err)
        })
        .finally(() => {
          refreshingForDayChange = false
        })
    }

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        checkDayChange()
      }
    }

    document.addEventListener('visibilitychange', handleVisibilityChange)
    window.addEventListener('focus', checkDayChange)
    const intervalId = window.setInterval(checkDayChange, DAY_CHECK_INTERVAL_MS)

    return () => {
      active = false
      document.removeEventListener('visibilitychange', handleVisibilityChange)
      window.removeEventListener('focus', checkDayChange)
      window.clearInterval(intervalId)
    }
  }, [])

  /** „Spróbuj ponownie” w stanie S-cele-blad. */
  const refreshGoals = useCallback(async () => {
    setLoading(true)
    setLoadFailed(false)
    await fetchGoals(() => true)
  }, [fetchGoals])

  /**
   * Zgodnie z kontraktem docs/api/goals.md:
   * klient dodaje nowo utworzony cel na początek listy i ustawia go jako wybrany.
   */
  const handleGoalCreated = useCallback((newGoal: Goal) => {
    setGoals((prev) => [newGoal, ...prev.filter((g) => g.id !== newGoal.id)])
    setSelectedGoalId(newGoal.id)
  }, [])

  /** Podmienia zaktualizowany cel na liście (po zapisie/cofnięciu postępu lub PATCH /api/goals/:id). */
  const handleGoalUpdated = useCallback((updatedGoal: Goal) => {
    setGoals((prev) => prev.map((g) => (g.id === updatedGoal.id ? updatedGoal : g)))
  }, [])

  /** Usuwa zarchiwizowany cel z listy i wybiera kolejny dostępny cel. */
  const handleGoalArchived = useCallback((goalId: string) => {
    setGoals((prev) => {
      const remaining = prev.filter((g) => g.id !== goalId)
      setSelectedGoalId((currentId) =>
        currentId === goalId ? (remaining[0]?.id ?? null) : currentId
      )
      return remaining
    })
  }, [])

  const selectedGoal = useMemo(
    () => goals.find((g) => g.id === selectedGoalId) ?? goals[0] ?? null,
    [goals, selectedGoalId]
  )

  return {
    goals,
    selectedGoal,
    selectedGoalId: selectedGoal?.id ?? null,
    today,
    loading,
    loadFailed,
    setSelectedGoalId,
    handleGoalCreated,
    handleGoalUpdated,
    handleGoalArchived,
    refreshGoals,
  }
}
