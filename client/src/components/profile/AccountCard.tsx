import { useState } from 'react'
import { Download, KeyRound, LogOut } from 'lucide-react'
import { apiExportData } from '../../api/profile'
import { useAuth } from '../../hooks/useAuth'
import { Button, Card } from '../ui'
import { PasswordForm } from './PasswordForm'

const EXPORT_FILE_NAME = 'secret-goals-moje-dane.json'

function downloadJson(data: unknown) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
  )
  const link = document.createElement('a')
  link.href = url
  link.download = EXPORT_FILE_NAME
  link.click()
  // Zwolnienie od razu po kliknięciu potrafi przerwać pobieranie
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

/** Konto: hasło, kopia danych i wylogowanie. Wylogowanie działa także, gdy profil się nie wczytał. */
export function AccountCard({ hasPassword }: { hasPassword?: boolean }) {
  const { user, logout, loggingOut } = useAuth()
  const [editingPassword, setEditingPassword] = useState(false)
  const [passwordSaved, setPasswordSaved] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState(false)

  const handleExport = async () => {
    setExporting(true)
    setExportError(false)
    try {
      downloadJson(await apiExportData())
    } catch (err: unknown) {
      console.error('Błąd podczas pobierania danych:', err)
      setExportError(true)
    } finally {
      setExporting(false)
    }
  }

  return (
    <Card aria-label="Konto" className="gap-3">
      <h2 className="m-0 font-sans text-label-lg font-semibold">Konto</h2>

      {editingPassword ? (
        <PasswordForm
          email={user?.email ?? null}
          onDone={() => {
            setEditingPassword(false)
            setPasswordSaved(true)
          }}
          onCancel={() => setEditingPassword(false)}
        />
      ) : hasPassword ? (
        <Button
          variant="secondary"
          size="md"
          icon={<KeyRound size={18} aria-hidden="true" />}
          onClick={() => {
            setPasswordSaved(false)
            setEditingPassword(true)
          }}
        >
          Zmień hasło
        </Button>
      ) : (
        hasPassword === false && (
          <p className="m-0 text-small leading-[1.45] text-muted">
            Logujesz się przez Google, więc to konto nie ma osobnego hasła.
          </p>
        )
      )}
      {passwordSaved && <output className="text-small text-accent-light">Hasło zmienione.</output>}

      <div className="grid gap-2.5 sm:grid-cols-2">
        <Button
          variant="secondary"
          size="md"
          icon={<Download size={18} aria-hidden="true" />}
          onClick={() => void handleExport()}
          disabled={exporting}
        >
          {exporting ? 'Przygotowuję…' : 'Pobierz moje dane'}
        </Button>
        <Button
          variant="danger"
          size="md"
          icon={<LogOut size={18} aria-hidden="true" />}
          onClick={() => void logout()}
          disabled={loggingOut}
        >
          {loggingOut ? 'Wylogowywanie…' : 'Wyloguj'}
        </Button>
      </div>
      {exportError && (
        <p role="alert" className="m-0 text-small text-danger">
          Nie udało się pobrać danych. Spróbuj ponownie.
        </p>
      )}
    </Card>
  )
}
