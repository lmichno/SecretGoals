import { apiRequest } from './client'

export interface AuthUser {
  id: string
  alias: string
  email: string | null
}

export interface CredentialsInput {
  email: string
  password: string
}

export interface RegisterInput extends CredentialsInput {
  /** Alias wylosowany w formularzu (apiSuggestAlias). Bez niego serwer losuje sam. */
  alias?: string
}
export type LoginInput = CredentialsInput

/**
 * GET /api/auth/alias: losuje wolny alias do pokazania w formularzu rejestracji
 */
export function apiSuggestAlias(): Promise<{ alias: string }> {
  return apiRequest<{ alias: string }>('/api/auth/alias', { method: 'GET' })
}

/**
 * POST /api/auth/register: tworzy konto z aliasem i od razu loguje (US01)
 */
export function apiRegister(credentials: RegisterInput): Promise<AuthUser> {
  return apiRequest<AuthUser>('/api/auth/register', {
    method: 'POST',
    body: credentials,
  })
}

/**
 * POST /api/auth/login: loguje użytkownika i ustawia ciasteczko sesyjne
 */
export function apiLogin(credentials: LoginInput): Promise<AuthUser> {
  return apiRequest<AuthUser>('/api/auth/login', {
    method: 'POST',
    body: credentials,
  })
}

/**
 * POST /api/auth/logout: czyści ciasteczko sesyjne
 */
export function apiLogout(): Promise<void> {
  return apiRequest<void>('/api/auth/logout', {
    method: 'POST',
  })
}

/**
 * GET /api/auth/me: zwraca profil zalogowanego użytkownika (jedyne miejsce z e-mailem, ADR-007)
 */
export function apiGetMe(): Promise<AuthUser> {
  return apiRequest<AuthUser>('/api/auth/me', {
    method: 'GET',
  })
}

export interface AuthProviders {
  google: boolean
}

/**
 * GET /api/auth/providers: które zewnętrzne metody logowania są włączone na serwerze (ADR-016).
 */
export function apiGetAuthProviders(): Promise<AuthProviders> {
  return apiRequest<AuthProviders>('/api/auth/providers', { method: 'GET' })
}

/**
 * Adres startu logowania przez Google. To pełne przejście strony (nie fetch), bo Google
 * musi pokazać własny ekran wyboru konta. Alias z formularza rejestracji trafia na nowe konto.
 */
export function googleAuthUrl(alias?: string | null): string {
  return alias ? `/api/auth/google?alias=${encodeURIComponent(alias)}` : '/api/auth/google'
}
