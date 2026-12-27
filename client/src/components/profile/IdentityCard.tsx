import { useState } from 'react'
import { Check, RotateCcw } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { apiSuggestAlias } from '../../api/auth'
import { ApiError } from '../../api/client'
import { apiChangeAlias } from '../../api/profile'
import { useAuth } from '../../hooks/useAuth'
import { enter, exit } from '../../lib/motion'
import { formatJoinedMonth } from '../../utils/profileFormat'
import { Avatar, Button, Card } from '../ui'

interface IdentityCardProps {
  alias: string
  /** undefined, dopóki profil się nie wczyta */
  joinedAt?: string
}

/**
 * Tożsamość: alias, data dołączenia i zmiana aliasu. Alias losuje serwer, własnego tekstu nie da
 * się wpisać (ADR-007), więc nikt nie poda tu prawdziwego imienia ani nazwy konta zespołu.
 */
export function IdentityCard({ alias, joinedAt }: IdentityCardProps) {
  const { setAlias } = useAuth()
  const [proposal, setProposal] = useState<string | null>(null)
  const [busy, setBusy] = useState<'draw' | 'save' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)

  const draw = async (message: string | null = null) => {
    setBusy('draw')
    setError(message)
    setSaved(false)
    try {
      setProposal((await apiSuggestAlias()).alias)
    } catch {
      setError('Nie udało się wylosować aliasu. Spróbuj ponownie.')
    } finally {
      setBusy(null)
    }
  }

  const save = async () => {
    if (!proposal) return
    setBusy('save')
    setError(null)
    try {
      setAlias((await apiChangeAlias(proposal)).alias)
      setProposal(null)
      setSaved(true)
      setBusy(null)
    } catch (err: unknown) {
      // Ktoś zajął alias w międzyczasie: od razu losujemy następny, komunikat zostaje widoczny
      if (err instanceof ApiError && err.status === 409) {
        await draw('Ktoś właśnie zajął ten alias. Wylosowaliśmy inny.')
        return
      }
      setError(err instanceof ApiError ? err.message : 'Nie udało się zapisać aliasu.')
      setBusy(null)
    }
  }

  return (
    <Card aria-label="Tożsamość" className="gap-3.5">
      <div className="flex items-center gap-3.5">
        <Avatar
          alias={alias}
          tone="accent"
          className="size-15 rounded-icon font-display text-title font-extrabold"
        />
        <div className="flex min-w-0 flex-col gap-0.5">
          <span
            data-testid="profile-alias"
            className="text-[20px] leading-tight font-bold break-words"
          >
            {alias}
          </span>
          <span className="min-h-5 text-small text-muted">
            {joinedAt && `w Secret Goals od ${formatJoinedMonth(joinedAt)}`}
          </span>
        </div>
      </div>

      <p className="m-0 text-small leading-[1.45] text-text-secondary">
        Inni widzą tylko Twój alias. Adres e-mail służy wyłącznie do logowania i nigdy nie jest
        pokazywany.
      </p>

      {proposal ? (
        <div className="flex flex-col gap-3 rounded-panel bg-surface-2 p-4">
          <div className="flex flex-col gap-0.5" aria-live="polite">
            <span className="text-small text-muted">Nowy alias</span>
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={proposal}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0, transition: enter('base') }}
                exit={{ opacity: 0, y: -8, transition: exit('fast') }}
                data-testid="alias-proposal"
                className="text-label-lg font-bold break-words"
              >
                {proposal}
              </motion.span>
            </AnimatePresence>
          </div>
          <p className="m-0 text-small leading-[1.45] text-muted">
            Po zapisaniu zmieni się też przy Twoich dotychczasowych wpisach i komentarzach.
          </p>
          <div className="grid grid-cols-2 gap-2.5">
            <Button
              variant="outline"
              size="md"
              icon={<RotateCcw size={16} aria-hidden="true" />}
              onClick={() => void draw()}
              disabled={busy !== null}
            >
              Losuj inny
            </Button>
            <Button
              size="md"
              icon={<Check size={18} aria-hidden="true" />}
              onClick={() => void save()}
              disabled={busy !== null}
            >
              {busy === 'save' ? 'Zapisuję…' : 'Zapisz alias'}
            </Button>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setProposal(null)
              setError(null)
            }}
            disabled={busy !== null}
          >
            Zostaw obecny
          </Button>
        </div>
      ) : (
        <Button
          variant="secondary"
          size="md"
          icon={<RotateCcw size={18} className="text-accent" aria-hidden="true" />}
          onClick={() => void draw()}
          disabled={busy !== null}
        >
          Losuj nowy alias
        </Button>
      )}

      {error && (
        <p role="alert" className="m-0 text-small text-danger">
          {error}
        </p>
      )}
      {saved && <output className="text-small text-accent-light">Alias zapisany.</output>}
    </Card>
  )
}
