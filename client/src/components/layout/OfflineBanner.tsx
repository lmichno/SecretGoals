import { WifiOff } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useOnlineStatus } from '../../hooks/useOnlineStatus'
import { enter, exit } from '../../lib/motion'

/**
 * Dyskretny baner informujący o utracie połączenia z internetem (ADR-024).
 * Znika automatycznie po odzyskaniu sieci.
 */
export function OfflineBanner() {
  const isOnline = useOnlineStatus()

  return (
    <AnimatePresence>
      {!isOnline && (
        <motion.div
          key="offline-banner"
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0, transition: enter('fast') }}
          exit={{ opacity: 0, y: -8, transition: exit('fast') }}
          className="border-b border-danger-border bg-danger-soft px-4 py-2.5 text-small text-danger"
        >
          <output
            aria-live="polite"
            className="mx-auto flex max-w-4xl items-center justify-center gap-2 text-center"
          >
            <WifiOff size={16} className="shrink-0" aria-hidden="true" />
            <span>
              Brak połączenia z internetem. Sprawdź sieć — nowe zmiany mogą się nie zapisać.
            </span>
          </output>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
