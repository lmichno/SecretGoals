import { AnimatedNumber } from './AnimatedNumber'
import { cn } from './cn'

interface StatTileProps {
  value: string
  label: string
  /** support: niebieski kafelek z liczbą wspierających. */
  tone?: 'neutral' | 'support'
  className?: string
}

/** Kafelek statystyki: duża liczba (Bricolage) i podpis pod nią. */
export function StatTile({ value, label, tone = 'neutral', className }: StatTileProps) {
  return (
    <div
      className={cn(
        'flex min-w-0 flex-col gap-0.5 rounded-control px-2.5 py-2.5 sm:px-3',
        tone === 'support' ? 'bg-support-soft' : 'bg-surface-2',
        className
      )}
    >
      <AnimatedNumber
        value={value}
        className="origin-left self-start font-display text-[clamp(15px,4.5vw,20px)] leading-tight font-bold break-words tabular-nums"
      />
      <span
        className={cn(
          'text-tiny leading-[1.3] break-words',
          tone === 'support' ? 'text-support-muted' : 'text-muted'
        )}
      >
        {label}
      </span>
    </div>
  )
}
