import { useId } from 'react'
import { cn } from './cn'

interface SwitchProps {
  label: string
  /** Jedno zdanie o tym, co zmienia ustawienie. */
  description?: string
  checked: boolean
  onChange: (checked: boolean) => void
  disabled?: boolean
  className?: string
}

/** Wiersz ustawienia z przełącznikiem; klikalna jest cała szerokość wiersza. */
export function Switch({
  label,
  description,
  checked,
  onChange,
  disabled,
  className,
}: SwitchProps) {
  const id = useId()
  return (
    <div className={cn('relative flex min-h-12 items-center justify-between gap-4', className)}>
      <div className="flex min-w-0 flex-col gap-0.5">
        <label
          htmlFor={id}
          className={cn(
            'text-body text-text after:absolute after:inset-0',
            disabled ? 'cursor-not-allowed' : 'cursor-pointer after:cursor-pointer'
          )}
        >
          {label}
        </label>
        {description && (
          <span id={`${id}-opis`} className="text-small leading-[1.45] text-muted">
            {description}
          </span>
        )}
      </div>
      <span className="relative inline-flex shrink-0">
        <input
          id={id}
          type="checkbox"
          role="switch"
          aria-checked={checked}
          checked={checked}
          disabled={disabled}
          aria-describedby={description ? `${id}-opis` : undefined}
          onChange={(e) => onChange(e.target.checked)}
          className="peer m-0 h-7 w-12 cursor-pointer appearance-none rounded-full border border-border-strong bg-surface-3 transition-colors checked:border-transparent checked:bg-accent disabled:cursor-not-allowed disabled:opacity-50"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-1 left-1 size-5 rounded-full bg-muted transition-[translate,background-color] peer-checked:translate-x-5 peer-checked:bg-accent-ink motion-reduce:transition-none"
        />
      </span>
    </div>
  )
}
