import type { ActivityDay } from '../../api/profile'
import { addDaysToDay, formatTargetDate } from '../../utils/progressFormat'
import { entriesWord } from '../../utils/profileFormat'
import { Card, cn } from '../ui'

const WEEKDAYS = ['pon.', 'wt.', 'śr.', 'czw.', 'pt.', 'sob.', 'niedz.']
const CELLS = 35

function heat(count: number): string {
  if (count === 0) return 'bg-surface-2'
  return count === 1 ? 'bg-heat-mid' : 'bg-accent'
}

/** Mapa aktywności: 5 tygodni od poniedziałku, kolor zależy od liczby wpisów postępu danego dnia. */
export function ActivityCard({ activity }: { activity: ActivityDay[] }) {
  const total = activity.reduce((sum, d) => sum + d.count, 0)
  const activeDays = activity.filter((d) => d.count > 0).length
  const lastDay = activity.at(-1)?.day
  // Dni bieżącego tygodnia, których jeszcze nie było: sam obrys, żeby nie wyglądały na opuszczone
  const upcoming = lastDay
    ? Array.from({ length: CELLS - activity.length }, (_, i) => addDaysToDay(lastDay, i + 1))
    : []

  return (
    <Card aria-label="Aktywność" className="gap-3.5">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="m-0 font-sans text-label-lg font-semibold">Aktywność</h2>
        <span className="text-small text-muted">ostatnie 5 tygodni</span>
      </div>
      <p className="sr-only">
        {`Ostatnie 5 tygodni: ${total} ${entriesWord(total)}, liczba dni z wpisem: ${activeDays}`}
      </p>
      <div aria-hidden="true" className="grid grid-cols-7 gap-1.5">
        {WEEKDAYS.map((name) => (
          <span key={name} className="text-center text-tiny text-muted">
            {name}
          </span>
        ))}
        {activity.map(({ day, count }) => (
          <span
            key={day}
            title={`${formatTargetDate(day)}: ${count} ${entriesWord(count)}`}
            className={cn('h-10 rounded-xs lg:h-12', heat(count))}
          />
        ))}
        {upcoming.map((day) => (
          <span key={day} className="h-10 rounded-xs border border-border lg:h-12" />
        ))}
      </div>
      <div className="flex items-center gap-2 text-caption text-muted" aria-hidden="true">
        <span>0</span>
        <span className="size-3 rounded-xs bg-surface-2" />
        <span className="size-3 rounded-xs bg-heat-mid" />
        <span className="size-3 rounded-xs bg-accent" />
        <span>2 lub więcej wpisów dziennie</span>
      </div>
    </Card>
  )
}
