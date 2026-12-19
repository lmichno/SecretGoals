import { AnimatePresence, motion } from 'motion/react'
import { Info } from 'lucide-react'
import { enter, exit } from '../../lib/motion'
import { Button } from '../ui'

interface GoogleAuthButtonProps {
  label: string
  disabled?: boolean
  /** Komunikat pod przyciskiem, np. że Google nie jest skonfigurowany na serwerze. */
  notice: string | null
  onClick: () => void
}

/**
 * Logo „G” w oficjalnych kolorach Google. Wyjątek od reguły „tylko lucide”:
 * wytyczne marki Google wymagają oryginalnego znaku na przycisku logowania.
 */
function GoogleLogo() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
      <path
        fill="#FFC107"
        d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"
      />
      <path
        fill="#FF3D00"
        d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"
      />
      <path
        fill="#4CAF50"
        d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"
      />
      <path
        fill="#1976D2"
        d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"
      />
    </svg>
  )
}

/**
 * Przycisk „Kontynuuj z Google” (ADR-016). Jest widoczny zawsze, także gdy serwer nie ma
 * skonfigurowanego Google: wtedy kliknięcie pokazuje tylko informację, bez błędów.
 */
export function GoogleAuthButton({ label, disabled, notice, onClick }: GoogleAuthButtonProps) {
  return (
    <div className="flex flex-col gap-2">
      <Button
        type="button"
        variant="secondary"
        size="xl"
        block
        icon={<GoogleLogo />}
        disabled={disabled}
        onClick={onClick}
      >
        {label}
      </Button>
      <AnimatePresence initial={false}>
        {notice && (
          <motion.output
            key="google-notice"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto', transition: enter('base') }}
            exit={{ opacity: 0, height: 0, transition: exit('fast') }}
            className="block overflow-hidden"
          >
            <span className="flex items-start gap-2 px-1 pt-0.5 text-small leading-[1.45] text-muted">
              <Info size={16} className="mt-0.5 shrink-0 text-support" aria-hidden="true" />
              {notice}
            </span>
          </motion.output>
        )}
      </AnimatePresence>
    </div>
  )
}
