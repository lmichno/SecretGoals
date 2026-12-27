import type { ButtonHTMLAttributes } from 'react'
import { cn } from '../../ui'

interface ChoiceChipProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  selected?: boolean
}

/** Podpowiedź do stuknięcia: gotowa nazwa, kwota, termin albo początek zdania. */
export function ChoiceChip({ selected = false, className, ...rest }: ChoiceChipProps) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      className={cn(
        'min-h-11 cursor-pointer rounded-control border px-3.5 py-2 text-left text-ui transition-colors',
        selected
          ? 'border-accent bg-accent-subtle font-semibold text-text'
          : 'border-border bg-surface font-medium text-text-secondary hover:border-border-strong hover:text-text',
        className
      )}
      {...rest}
    />
  )
}
