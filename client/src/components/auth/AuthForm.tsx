import { useState, useCallback, useEffect, useRef, type FormEvent } from 'react'
import { Eye, EyeOff, Lock, RotateCcw } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { Avatar, Button, InfoNote, SegmentedControl, TextField } from '../ui'
import { useAuth } from '../../hooks/useAuth'
import { apiGetAuthProviders, apiSuggestAlias, googleAuthUrl, type AuthUser } from '../../api/auth'
import { ApiError } from '../../api/client'
import { enter, exit } from '../../lib/motion'
import { GoogleAuthButton } from './GoogleAuthButton'

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const PASSWORD_MIN_LENGTH = 8
const PASSWORD_DIGIT_REGEX = /\d/

type AuthMode = 'login' | 'register'

const GOOGLE_UNAVAILABLE_MESSAGE =
  'Logowanie przez Google jest chwilowo niedostępne. Użyj e-maila i hasła.'
const GOOGLE_FAILED_MESSAGE = 'Nie udało się zalogować przez Google. Spróbuj ponownie.'

/**
 * Po powrocie z /api/auth/google serwer dopisuje ?google=blad|niedostepne (ADR-016).
 * Czytamy to raz i od razu czyścimy adres, żeby komunikat nie wracał po odświeżeniu.
 */
function readGoogleRedirectResult(): { formError: string | null; notice: string | null } {
  if (typeof window === 'undefined') return { formError: null, notice: null }
  const params = new URLSearchParams(window.location.search)
  const result = params.get('google')
  if (!result) return { formError: null, notice: null }
  params.delete('google')
  const query = params.toString()
  window.history.replaceState(
    window.history.state,
    '',
    `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`
  )
  return result === 'niedostepne'
    ? { formError: null, notice: GOOGLE_UNAVAILABLE_MESSAGE }
    : { formError: GOOGLE_FAILED_MESSAGE, notice: null }
}

/** Wysuwanie i zwijanie pól, które są tylko w rejestracji. */
const collapse = {
  initial: { opacity: 0, height: 0 },
  animate: { opacity: 1, height: 'auto', transition: enter('base') },
  exit: { opacity: 0, height: 0, transition: exit('base') },
}

interface FieldErrors {
  email?: string
  password?: string
  confirmPassword?: string
  terms?: string
  alias?: string
}

interface AuthFormProps {
  defaultMode?: AuthMode
  onSuccess?: (user: AuthUser) => void
  className?: string
}

/**
 * Komponent formularza logowania i rejestracji (US01).
 * Odwzorowuje prototyp v2 (Auth.dc.html / DesktopAuth.dc.html).
 */
export function AuthForm({ defaultMode = 'login', onSuccess, className }: AuthFormProps) {
  const { login, register, sessionExpired } = useAuth()

  const [mode, setMode] = useState<AuthMode>(defaultMode)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [acceptTerms, setAcceptTerms] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  // Alias losuje serwer (GET /api/auth/alias); ten sam trafia potem do rejestracji.
  // Każde „Losuj” zwiększa aliasRound, a efekt poniżej pobiera wtedy nowy alias.
  const [alias, setAlias] = useState<string | null>(null)
  const [aliasRound, setAliasRound] = useState(0)
  const [aliasLoading, setAliasLoading] = useState(defaultMode === 'register')
  const fetchedAliasRound = useRef(-1)

  const [googleRedirect] = useState(readGoogleRedirectResult)
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(googleRedirect.formError)
  const [errors, setErrors] = useState<FieldErrors>({})
  // null = jeszcze nie wiemy; przycisk Google i tak jest widoczny
  const [googleEnabled, setGoogleEnabled] = useState<boolean | null>(null)
  const [googleNotice, setGoogleNotice] = useState<string | null>(googleRedirect.notice)

  useEffect(() => {
    let cancelled = false
    apiGetAuthProviders()
      .then((providers) => {
        if (!cancelled) setGoogleEnabled(providers.google)
      })
      .catch(() => {
        // Brak odpowiedzi traktujemy jak wyłączone Google; to nie jest błąd formularza
        if (!cancelled) setGoogleEnabled(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  const handleModeChange = useCallback(
    (newMode: AuthMode) => {
      setMode(newMode)
      if (newMode === 'register' && alias === null) {
        setAliasLoading(true)
        setAliasRound((prev) => prev + 1)
      }
      setFormError(null)
      setErrors({})
      setGoogleNotice(null)
      setPassword('')
      setConfirmPassword('')
      setAcceptTerms(false)
    },
    [alias]
  )

  const isRegister = mode === 'register'

  useEffect(() => {
    if (!isRegister || fetchedAliasRound.current === aliasRound) return
    fetchedAliasRound.current = aliasRound
    let cancelled = false
    let finished = false

    apiSuggestAlias()
      .then(({ alias: suggested }) => {
        if (!cancelled) setAlias(suggested)
      })
      .catch(() => {
        // Bez podpowiedzi serwer i tak wylosuje alias przy rejestracji
        if (!cancelled) {
          setErrors((prev) => ({
            ...prev,
            alias: 'Nie udało się wylosować aliasu. Spróbuj ponownie.',
          }))
        }
      })
      .finally(() => {
        finished = true
        if (!cancelled) setAliasLoading(false)
      })

    return () => {
      cancelled = true
      // Przerwane żądanie (np. zmiana zakładki) powtórzymy po powrocie do rejestracji
      if (!finished) fetchedAliasRound.current = -1
    }
  }, [isRegister, aliasRound])

  /** Prosi o nowy alias; message zostaje pod aliasem (np. informacja, że poprzedni był zajęty) */
  const rerollAlias = useCallback((message?: string) => {
    setAliasLoading(true)
    setErrors((prev) => ({ ...prev, alias: message }))
    setAliasRound((prev) => prev + 1)
  }, [])

  const handleRerollAlias = useCallback(() => rerollAlias(), [rerollAlias])

  const handleGoogle = () => {
    setFormError(null)
    if (googleEnabled === false) {
      setGoogleNotice(GOOGLE_UNAVAILABLE_MESSAGE)
      return
    }
    if (mode === 'register' && !acceptTerms) {
      setErrors((prev) => ({
        ...prev,
        terms: 'Musisz zaakceptować regulamin i politykę prywatności',
      }))
      return
    }
    // Pełne przejście do Google; alias z formularza trafia na nowe konto
    window.location.assign(googleAuthUrl(mode === 'register' ? alias : null))
  }

  const validate = (): boolean => {
    const newErrors: FieldErrors = {}
    const trimmedEmail = email.trim()

    if (!trimmedEmail) {
      newErrors.email = 'Podaj adres e-mail'
    } else if (!EMAIL_REGEX.test(trimmedEmail)) {
      newErrors.email = 'Podaj poprawny adres e-mail'
    }

    if (!password) {
      newErrors.password = 'Podaj hasło'
    } else if (mode === 'register') {
      if (password.length < PASSWORD_MIN_LENGTH || !PASSWORD_DIGIT_REGEX.test(password)) {
        newErrors.password = 'Hasło musi mieć co najmniej 8 znaków, w tym cyfrę'
      }
    }

    if (mode === 'register') {
      if (!confirmPassword) {
        newErrors.confirmPassword = 'Wpisz hasło jeszcze raz'
      } else if (password !== confirmPassword) {
        newErrors.confirmPassword = 'Hasła muszą być identyczne'
      }

      if (!acceptTerms) {
        newErrors.terms = 'Musisz zaakceptować regulamin i politykę prywatności'
      }
    }

    setErrors(newErrors)
    return Object.keys(newErrors).length === 0
  }

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setFormError(null)

    if (!validate()) {
      return
    }

    setSubmitting(true)

    try {
      if (mode === 'login') {
        const user = await login({ email: email.trim(), password })
        onSuccess?.(user)
      } else {
        const user = await register({ email: email.trim(), password, alias: alias ?? undefined })
        onSuccess?.(user)
      }
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        if (err.fields) {
          setErrors((prev) => ({
            ...prev,
            ...err.fields,
          }))
          // Alias ktoś zajął w międzyczasie: od razu losujemy nowy, komunikat zostaje widoczny
          if (err.fields.alias) rerollAlias(err.fields.alias)
        } else {
          setFormError(err.message)
        }
      } else if (err instanceof Error) {
        setFormError(err.message)
      } else {
        setFormError('Wystąpił błąd podczas komunikacji z serwerem. Spróbuj ponownie.')
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className={className}>
      <div className="flex flex-col gap-6">
        <SegmentedControl
          label="Logowanie lub rejestracja"
          value={mode}
          onChange={handleModeChange}
          options={[
            { value: 'login', label: 'Logowanie' },
            { value: 'register', label: 'Rejestracja' },
          ]}
        />

        <AnimatePresence initial={false}>
          {formError && (
            <motion.div
              key="form-error"
              role="alert"
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0, x: [0, -6, 6, -3, 3, 0], transition: enter('slow') }}
              exit={{ opacity: 0, y: -6, transition: exit('fast') }}
              className="rounded-control border border-danger-border bg-surface p-3 text-small text-danger"
            >
              {formError}
            </motion.div>
          )}
        </AnimatePresence>

        <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-3.5">
          <AnimatePresence initial={false}>
            {sessionExpired && mode === 'login' && (
              <motion.output
                key="session-expired"
                {...collapse}
                className="flex items-start gap-2.5 overflow-hidden rounded-control bg-support-soft px-3.5 py-3"
              >
                <Lock size={20} className="mt-px shrink-0 text-support" aria-hidden="true" />
                <div className="flex flex-col gap-0.5 text-support-text">
                  <span className="text-ui font-semibold">Sesja wygasła</span>
                  <span className="text-small leading-[1.45] opacity-90">
                    Zaloguj się ponownie, a wrócisz do swoich celów.
                  </span>
                </div>
              </motion.output>
            )}
          </AnimatePresence>
          <TextField
            label="E-mail"
            type="email"
            id="auth-email"
            autoComplete="email"
            placeholder="ty@przyklad.pl"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value)
              if (errors.email) {
                setErrors((prev) => ({ ...prev, email: undefined }))
              }
            }}
            error={errors.email}
            disabled={submitting}
          />

          <TextField
            label="Hasło"
            type={showPassword ? 'text' : 'password'}
            id="auth-password"
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            placeholder={mode === 'login' ? 'Twoje hasło' : 'Min. 8 znaków'}
            value={password}
            onChange={(e) => {
              setPassword(e.target.value)
              if (errors.password) {
                setErrors((prev) => ({ ...prev, password: undefined }))
              }
            }}
            error={errors.password}
            hint={mode === 'register' ? 'Co najmniej 8 znaków, w tym cyfra.' : undefined}
            labelAside={
              mode === 'login' ? (
                <span className="text-small text-accent-light">Nie pamiętasz hasła?</span>
              ) : undefined
            }
            trailing={
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Ukryj hasło' : 'Pokaż hasło'}
                className="inline-flex size-11 items-center justify-center rounded-chip text-muted hover:text-text cursor-pointer"
                disabled={submitting}
              >
                {showPassword ? (
                  <EyeOff size={20} aria-hidden="true" />
                ) : (
                  <Eye size={20} aria-hidden="true" />
                )}
              </button>
            }
            disabled={submitting}
          />

          <AnimatePresence initial={false}>
            {mode === 'register' && (
              <motion.div key="register-fields" {...collapse} className="-m-1 overflow-hidden p-1">
                <div className="flex flex-col gap-3.5">
                  <TextField
                    label="Powtórz hasło"
                    type={showPassword ? 'text' : 'password'}
                    id="auth-password-repeat"
                    autoComplete="new-password"
                    placeholder="Wpisz hasło jeszcze raz"
                    value={confirmPassword}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value)
                      if (errors.confirmPassword) {
                        setErrors((prev) => ({ ...prev, confirmPassword: undefined }))
                      }
                    }}
                    error={errors.confirmPassword}
                    disabled={submitting}
                  />

                  <div className="flex flex-col gap-2.5 rounded-panel border border-border bg-surface p-3.5 px-4">
                    <span className="text-caption font-semibold uppercase tracking-[0.06em] text-accent-light">
                      Twój anonimowy alias
                    </span>
                    <div className="flex items-center justify-between gap-2.5">
                      <div className="flex items-center gap-2.5" aria-live="polite">
                        {alias ? (
                          <AnimatePresence mode="wait" initial={false}>
                            <motion.span
                              key={alias}
                              initial={{ opacity: 0, y: 8, scale: 0.96 }}
                              animate={{ opacity: 1, y: 0, scale: 1, transition: enter('base') }}
                              exit={{ opacity: 0, y: -8, transition: exit('fast') }}
                              className="flex items-center gap-2.5"
                            >
                              <Avatar alias={alias} tone="accent" size="md" />
                              <span
                                className="text-label-lg font-bold text-text"
                                data-testid="register-alias"
                              >
                                {alias}
                              </span>
                            </motion.span>
                          </AnimatePresence>
                        ) : (
                          <span className="text-ui text-muted">
                            {aliasLoading ? 'Losuję alias...' : 'Alias wylosujemy przy rejestracji'}
                          </span>
                        )}
                      </div>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        icon={<RotateCcw size={14} className="text-accent" />}
                        onClick={handleRerollAlias}
                        disabled={submitting || aliasLoading}
                      >
                        Losuj
                      </Button>
                    </div>
                    {errors.alias ? (
                      <span role="alert" className="text-caption text-danger">
                        {errors.alias}
                      </span>
                    ) : (
                      <span className="text-caption leading-[1.45] text-muted">
                        Pod tym aliasem inni zobaczą Twoje cele i wpisy. Nie podoba Ci się? Wylosuj
                        inny.
                      </span>
                    )}
                  </div>

                  <div className="flex flex-col gap-1">
                    <label className="flex items-start gap-2.5 text-small leading-[1.45] text-text-secondary cursor-pointer">
                      <input
                        type="checkbox"
                        checked={acceptTerms}
                        onChange={(e) => {
                          setAcceptTerms(e.target.checked)
                          if (errors.terms) {
                            setErrors((prev) => ({ ...prev, terms: undefined }))
                          }
                        }}
                        className="size-5 shrink-0 rounded-[4px] accent-accent cursor-pointer"
                        disabled={submitting}
                      />
                      <span>
                        Akceptuję{' '}
                        <a
                          href="/regulamin.html"
                          target="_blank"
                          rel="noopener"
                          className="text-accent-light underline"
                        >
                          regulamin
                        </a>{' '}
                        i{' '}
                        <a
                          href="/polityka-prywatnosci.html"
                          target="_blank"
                          rel="noopener"
                          className="text-accent-light underline"
                        >
                          politykę prywatności
                        </a>
                        .
                      </span>
                    </label>
                    {errors.terms && (
                      <span className="text-caption text-danger">{errors.terms}</span>
                    )}
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <Button
            type="submit"
            variant="primary"
            size="xl"
            block
            disabled={submitting}
            className="mt-1"
          >
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={submitting ? 'submitting' : mode}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0, transition: enter('fast') }}
                exit={{ opacity: 0, y: -6, transition: exit('fast') }}
              >
                {submitting ? 'Proszę czekać...' : mode === 'login' ? 'Zaloguj się' : 'Załóż konto'}
              </motion.span>
            </AnimatePresence>
          </Button>
        </form>

        <div className="flex flex-col gap-4">
          <div className="flex items-center gap-3" aria-hidden="true">
            <span className="h-px flex-1 bg-border" />
            <span className="text-caption font-semibold uppercase tracking-[0.06em] text-muted">
              lub
            </span>
            <span className="h-px flex-1 bg-border" />
          </div>
          <GoogleAuthButton
            label="Kontynuuj z Google"
            disabled={submitting}
            notice={googleNotice}
            onClick={handleGoogle}
          />
        </div>

        <InfoNote>
          E-mail służy tylko do logowania. Nigdy nie pokazujemy go innym użytkownikom.
        </InfoNote>

        <p className="m-0 text-center text-ui text-muted">
          <span>{mode === 'login' ? 'Nie masz konta? ' : 'Masz już konto? '}</span>
          <button
            type="button"
            onClick={() => handleModeChange(mode === 'login' ? 'register' : 'login')}
            className="cursor-pointer font-semibold text-accent-light hover:text-accent-lighter p-1 inline-flex"
            disabled={submitting}
          >
            {mode === 'login' ? 'Załóż je' : 'Zaloguj się'}
          </button>
        </p>
      </div>
    </div>
  )
}
