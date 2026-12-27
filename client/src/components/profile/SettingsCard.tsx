import type { ProfileSettings } from '../../api/profile'
import { Card, Switch } from '../ui'

interface SettingsCardProps {
  settings: ProfileSettings
  saving: keyof ProfileSettings | null
  error: string | null
  onChange: (key: keyof ProfileSettings, value: boolean) => void
}

/** Ustawienia widoczności w Społeczności. Zapisują się od razu po przełączeniu. */
export function SettingsCard({ settings, saving, error, onChange }: SettingsCardProps) {
  return (
    <Card aria-label="Ustawienia" className="gap-3">
      <h2 className="m-0 font-sans text-label-lg font-semibold">Ustawienia</h2>
      <Switch
        label="Pokazuj moje kamienie milowe w feedzie"
        description="Po wyłączeniu widzisz je tylko Ty."
        checked={settings.showMilestones}
        disabled={saving !== null}
        onChange={(value) => onChange('showMilestones', value)}
        className="border-t border-border pt-3"
      />
      <Switch
        label="Ukryj mnie w „Podobne cele”"
        description="Twoje publiczne wpisy zostają w zakładce „Dla Ciebie”."
        checked={settings.hideInSimilar}
        disabled={saving !== null}
        onChange={(value) => onChange('hideInSimilar', value)}
        className="border-t border-border pt-3"
      />
      {error && (
        <p role="alert" className="m-0 text-small text-danger">
          {error}
        </p>
      )}
    </Card>
  )
}
