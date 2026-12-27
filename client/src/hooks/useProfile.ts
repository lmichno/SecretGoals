import { useCallback, useEffect, useState } from 'react'
import {
  apiGetProfile,
  apiUpdateSettings,
  type Profile,
  type ProfileSettings,
} from '../api/profile'

export interface UseProfileResult {
  profile: Profile | null
  loadFailed: boolean
  reload: () => void
  /** Ustawienie właśnie zapisywane; jego przełącznik jest wtedy zablokowany. */
  savingSetting: keyof ProfileSettings | null
  settingsError: string | null
  changeSetting: (key: keyof ProfileSettings, value: boolean) => Promise<void>
}

/** Dane ekranu Profil. Przełączniki zmieniają się od razu, a po błędzie wracają do poprzedniej wartości. */
export function useProfile(): UseProfileResult {
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loadFailed, setLoadFailed] = useState(false)
  const [savingSetting, setSavingSetting] = useState<keyof ProfileSettings | null>(null)
  const [settingsError, setSettingsError] = useState<string | null>(null)

  const fetchProfile = useCallback(
    (isActive: () => boolean) =>
      apiGetProfile()
        .then((data) => {
          if (isActive()) setProfile(data)
        })
        .catch((err: unknown) => {
          if (!isActive()) return
          console.error('Błąd podczas pobierania profilu:', err)
          setLoadFailed(true)
        }),
    []
  )

  useEffect(() => {
    let active = true
    void fetchProfile(() => active)
    return () => {
      active = false
    }
  }, [fetchProfile])

  const reload = useCallback(() => {
    setLoadFailed(false)
    void fetchProfile(() => true)
  }, [fetchProfile])

  const changeSetting = useCallback(async (key: keyof ProfileSettings, value: boolean) => {
    const apply = (settings: Partial<ProfileSettings>) =>
      setProfile((prev) => prev && { ...prev, settings: { ...prev.settings, ...settings } })

    setSettingsError(null)
    setSavingSetting(key)
    apply({ [key]: value })
    try {
      apply(await apiUpdateSettings({ [key]: value }))
    } catch (err: unknown) {
      console.error('Błąd podczas zapisu ustawień:', err)
      apply({ [key]: !value })
      setSettingsError('Nie udało się zapisać ustawienia. Spróbuj ponownie.')
    } finally {
      setSavingSetting(null)
    }
  }, [])

  return { profile, loadFailed, reload, savingSetting, settingsError, changeSetting }
}
