import { RotateCcw } from 'lucide-react'
import { AccountCard } from '../components/profile/AccountCard'
import { ActivityCard } from '../components/profile/ActivityCard'
import { DocumentsCard } from '../components/profile/DocumentsCard'
import { IdentityCard } from '../components/profile/IdentityCard'
import { SettingsCard } from '../components/profile/SettingsCard'
import { Button, Card, StatTile } from '../components/ui'
import { useAuth } from '../hooks/useAuth'
import { useProfile } from '../hooks/useProfile'
import { pluralDays } from '../utils/progressFormat'

/**
 * Profil (Profile.dc.html / DesktopProfile.dc.html): alias, statystyki, aktywność, ustawienia,
 * konto i dokumenty. Alias, konto i dokumenty działają także wtedy, gdy GET /api/profile zawiedzie.
 */
export function ProfilePage() {
  const { user } = useAuth()
  const { profile, loadFailed, reload, savingSetting, settingsError, changeSetting } = useProfile()
  if (!user) return null

  const stats = profile?.stats
  const tiles = [
    { label: 'aktywne cele', value: stats?.activeGoals },
    { label: 'ukończone cele', value: stats?.completedGoals },
    { label: 'najdłuższa seria', value: stats && pluralDays(stats.longestStreakDays) },
    { label: 'otrzymane wsparcie', value: stats?.supportReceived },
    { label: 'udzielone wsparcie', value: stats?.supportGiven },
  ]

  return (
    <main className="flex max-w-6xl flex-col gap-3.5 px-5 pt-[18px] pb-6 lg:gap-6 lg:px-[clamp(16px,4vw,48px)] lg:pt-8 lg:pb-12">
      <h1 className="m-0 font-display text-heading font-bold lg:text-page">Profil</h1>

      <div className="grid items-start gap-3.5 lg:gap-5 xl:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-3.5 lg:gap-5">
          <IdentityCard alias={user.alias} joinedAt={profile?.createdAt} />

          {loadFailed ? (
            <Card role="alert" className="items-start gap-3">
              <p className="m-0 text-body text-text-secondary">
                Nie udało się wczytać statystyk i ustawień. Sprawdź połączenie z internetem.
              </p>
              <Button
                variant="secondary"
                size="md"
                icon={<RotateCcw size={18} aria-hidden="true" />}
                onClick={reload}
              >
                Spróbuj ponownie
              </Button>
            </Card>
          ) : (
            <Card aria-label="Statystyki" aria-busy={!profile} className="gap-3.5">
              <h2 className="m-0 font-sans text-label-lg font-semibold">Statystyki</h2>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-6">
                {tiles.map(({ label, value }, i) => (
                  <StatTile
                    key={label}
                    label={label}
                    value={value === undefined ? '–' : String(value)}
                    className={i === 2 ? 'col-span-2' : i < 2 ? 'sm:col-span-2' : 'sm:col-span-3'}
                  />
                ))}
              </div>
            </Card>
          )}

          {profile && <ActivityCard activity={profile.activity} />}
        </div>

        <div className="flex min-w-0 flex-col gap-3.5 lg:gap-5">
          {profile && (
            <SettingsCard
              settings={profile.settings}
              saving={savingSetting}
              error={settingsError}
              onChange={(key, value) => void changeSetting(key, value)}
            />
          )}
          <AccountCard hasPassword={profile?.hasPassword} />
          <DocumentsCard />
        </div>
      </div>
    </main>
  )
}
