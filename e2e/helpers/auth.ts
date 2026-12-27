import { randomUUID } from 'node:crypto'
import { expect, type Page } from '@playwright/test'

/** Format generowanego aliasu: PrzymiotnikRzeczownikLiczba (polskie litery + cyfry). */
export const ALIAS_PATTERN = /^[A-ZĄĆĘŁŃÓŚŹŻ][a-ząćęłńóśźż]+[A-ZĄĆĘŁŃÓŚŹŻ][a-ząćęłńóśźż]+\d+$/

export interface TestCredentials {
  email: string
  password: string
}

export function createTestCredentials(prefix = 'uat'): TestCredentials {
  const token = randomUUID().slice(0, 8)
  return {
    email: `${prefix}.${token}@secretgoals.test`,
    password: 'SecretGoal123!',
  }
}

/**
 * Rejestruje nowego użytkownika przez formularz UI i zwraca przypisany anonimowy alias.
 */
export async function registerViaUi(page: Page, credentials: TestCredentials): Promise<string> {
  await page.goto('/cele')

  await page.getByRole('tab', { name: 'Rejestracja' }).click()
  await page.locator('#auth-email').fill(credentials.email)
  await page.locator('#auth-password').fill(credentials.password)
  await page.locator('#auth-password-repeat').fill(credentials.password)
  await page.getByRole('checkbox').check()

  // Alias z formularza musi trafić do konta (błąd z 2026-12-18: konto dostawało inny)
  const formAlias = page.getByTestId('register-alias')
  await expect(formAlias).toHaveText(ALIAS_PATTERN)
  const chosenAlias = (await formAlias.textContent())?.trim() ?? ''

  await page.getByRole('button', { name: 'Załóż konto' }).click()

  await expect(page.getByRole('heading', { name: 'Witaj w Secret Goals' })).toBeVisible()

  const aliasLocator = page.getByTestId('user-alias')
  const alias = (await aliasLocator.textContent())?.trim() ?? ''

  expect(alias).toMatch(ALIAS_PATTERN)
  expect(alias).toBe(chosenAlias)
  return alias
}

/**
 * Loguje istniejącego użytkownika przez formularz UI.
 */
export async function loginViaUi(page: Page, credentials: TestCredentials): Promise<void> {
  await page.goto('/cele')
  await page.getByRole('tab', { name: 'Logowanie' }).click()
  await page.locator('#auth-email').fill(credentials.email)
  await page.locator('#auth-password').fill(credentials.password)
  await page.getByRole('button', { name: 'Zaloguj się' }).click()
}

/**
 * Nawiguje do pozycji w widocznym pasku nawigacji (pasek boczny na desktopie / dolna nawigacja na mobile).
 * Na desktopie do profilu prowadzi karta z aliasem („Twój profil”) w osobnym <nav aria-label="Konto">.
 */
export async function navigateToSection(
  page: Page,
  section: 'Cele' | 'Społeczność' | 'Profil'
): Promise<void> {
  const visibleNavs = page.locator(
    'nav[aria-label="Główna nawigacja"]:visible, nav[aria-label="Konto"]:visible'
  )
  await visibleNavs.getByRole('link', { name: section }).click()
}
