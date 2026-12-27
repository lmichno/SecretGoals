import { useState, type FormEvent } from 'react'
import { ApiError } from '../../api/client'
import { apiChangePassword } from '../../api/profile'
import { Button, TextField } from '../ui'

interface PasswordFormProps {
  /** Dla menedżera haseł, żeby zaktualizował właściwe konto. Niewidoczne na ekranie. */
  email: string | null
  onDone: () => void
  onCancel: () => void
}

interface FieldErrors {
  currentPassword?: string
  newPassword?: string
  repeat?: string
}

/** Zmiana hasła. Reguły takie jak w rejestracji: co najmniej 8 znaków, w tym cyfra. */
export function PasswordForm({ email, onDone, onCancel }: PasswordFormProps) {
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [repeat, setRepeat] = useState('')
  const [errors, setErrors] = useState<FieldErrors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setFormError(null)
    const next: FieldErrors = {}
    if (!currentPassword) next.currentPassword = 'Podaj obecne hasło'
    if (newPassword.length < 8 || !/\d/.test(newPassword)) {
      next.newPassword = 'Hasło musi mieć co najmniej 8 znaków, w tym cyfrę'
    }
    if (repeat !== newPassword) next.repeat = 'Hasła muszą być identyczne'
    setErrors(next)
    if (Object.keys(next).length > 0) return

    setSubmitting(true)
    try {
      await apiChangePassword({ currentPassword, newPassword })
      onDone()
    } catch (err: unknown) {
      if (err instanceof ApiError && err.fields) setErrors(err.fields)
      else setFormError(err instanceof ApiError ? err.message : 'Nie udało się zmienić hasła.')
      setSubmitting(false)
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      aria-label="Zmiana hasła"
      className="flex flex-col gap-3.5"
    >
      <input type="text" autoComplete="username" value={email ?? ''} readOnly hidden />
      <TextField
        label="Obecne hasło"
        type="password"
        autoComplete="current-password"
        value={currentPassword}
        onChange={(e) => setCurrentPassword(e.target.value)}
        error={errors.currentPassword}
        disabled={submitting}
      />
      <TextField
        label="Nowe hasło"
        type="password"
        autoComplete="new-password"
        hint="Co najmniej 8 znaków, w tym cyfra."
        value={newPassword}
        onChange={(e) => setNewPassword(e.target.value)}
        error={errors.newPassword}
        disabled={submitting}
      />
      <TextField
        label="Powtórz nowe hasło"
        type="password"
        autoComplete="new-password"
        value={repeat}
        onChange={(e) => setRepeat(e.target.value)}
        error={errors.repeat}
        disabled={submitting}
      />
      {formError && (
        <p role="alert" className="m-0 text-small text-danger">
          {formError}
        </p>
      )}
      <div className="grid grid-cols-2 gap-2.5">
        <Button variant="outline" size="md" onClick={onCancel} disabled={submitting}>
          Anuluj
        </Button>
        <Button type="submit" size="md" disabled={submitting}>
          {submitting ? 'Zapisuję…' : 'Zapisz hasło'}
        </Button>
      </div>
    </form>
  )
}
