import type { ReactNode } from 'react'
import { useId } from 'react'
import type { LucideIcon } from 'lucide-react'
import { Badge, cn } from '../../ui'

interface OptionCardProps {
  name: string
  value: string
  checked: boolean
  onSelect: () => void
  icon: LucideIcon
  title: string
  description: string
  /** Krótka etykieta przy tytule, np. „Polecane”. */
  badge?: string
  disabled?: boolean
  /** Na telefonie ikona nad tekstem, żeby zmieściły się dwie kolumny. */
  stacked?: boolean
  /** Dodatkowe pole pokazywane pod opisem wybranej opcji. */
  children?: ReactNode
}

/** Duży kafelek jednokrotnego wyboru (radio) w kreatorze celu. */
export function OptionCard({
  name,
  value,
  checked,
  onSelect,
  icon: Icon,
  title,
  description,
  badge,
  disabled,
  stacked = false,
  children,
}: OptionCardProps) {
  const id = useId()
  return (
    <div
      className={cn(
        'rounded-tile border transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent',
        checked ? 'border-accent bg-accent-subtle' : 'border-border bg-surface',
        !checked && !disabled && 'hover:border-border-strong'
      )}
    >
      <label
        className={cn(
          'flex p-3.5',
          stacked
            ? 'h-full flex-col gap-2.5 sm:flex-row sm:items-center sm:gap-3.5'
            : 'items-center gap-3.5',
          disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'
        )}
      >
        <input
          type="radio"
          name={name}
          value={value}
          checked={checked}
          onChange={onSelect}
          disabled={disabled}
          aria-labelledby={`${id}-title`}
          aria-describedby={`${id}-desc`}
          className="sr-only"
        />
        <span
          aria-hidden="true"
          className={cn(
            'flex size-11 shrink-0 items-center justify-center rounded-control transition-colors',
            checked ? 'bg-accent text-accent-ink' : 'bg-surface-2 text-text-secondary'
          )}
        >
          <Icon size={22} />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span id={`${id}-title`} className="text-body-lg font-semibold text-text">
              {title}
            </span>
            {badge && <Badge tone="accent-soft">{badge}</Badge>}
          </span>
          <span id={`${id}-desc`} className="text-small leading-snug text-muted">
            {description}
          </span>
        </span>
      </label>
      {checked && children && <div className="px-3.5 pb-3.5">{children}</div>}
    </div>
  )
}
