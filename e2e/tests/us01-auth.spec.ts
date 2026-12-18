import { expect, test } from '@playwright/test'
import {
  ALIAS_PATTERN,
  createTestCredentials,
  loginViaUi,
  navigateToSection,
  registerViaUi,
} from '../helpers/auth'

test.describe('US01 – Rejestracja, logowanie, sesja i prywatność', () => {
  test('sc. 1: rejestracja poprawnym e-mailem i hasłem pokazuje ekran powitalny z aliasem i utrzymuje sesję po odświeżeniu', async ({
    page,
  }) => {
    const creds = createTestCredentials('us01-reg')

    const alias = await registerViaUi(page, creds)
    expect(alias).toMatch(ALIAS_PATTERN)

    // Odświeżenie strony potwierdza trwałość sesji w ciasteczku httpOnly sg_token
    await page.reload()
    await expect(page.getByRole('heading', { name: 'Witaj w Secret Goals' })).toBeVisible()
    await expect(page.locator('body')).toContainText(alias)
  })

  test('błędy walidacji formularza rejestracji zatrzymują wysłanie i pokazują komunikaty pod polami', async ({
    page,
  }) => {
    await page.goto('/cele')
    await page.getByRole('tab', { name: 'Rejestracja' }).click()

    await page.locator('#auth-email').fill('niepoprawny-email')
    await page.locator('#auth-password').fill('krotkie')
    await page.locator('#auth-password-repeat').fill('inne1234')
    await page.getByRole('button', { name: 'Załóż konto' }).click()

    await expect(page.getByText('Podaj poprawny adres e-mail')).toBeVisible()
    await expect(page.getByText('Hasło musi mieć co najmniej 8 znaków, w tym cyfrę')).toBeVisible()
    await expect(page.getByText('Hasła muszą być identyczne')).toBeVisible()
    await expect(
      page.getByText('Musisz zaakceptować regulamin i politykę prywatności')
    ).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Witaj w Secret Goals' })).toHaveCount(0)
  })

  test('rejestracja zajętym e-mailem (także inną wielkością liter) wyświetla błąd pod polem', async ({
    page,
    browser,
  }) => {
    const creds = createTestCredentials('us01-dup')
    await registerViaUi(page, creds)

    // Osobny kontekst przeglądarki symuluje drugą osobę próbującą użyć tego samego e-maila
    const secondContext = await browser.newContext()
    const secondPage = await secondContext.newPage()
    try {
      await secondPage.goto('/cele')
      await secondPage.getByRole('tab', { name: 'Rejestracja' }).click()
      await secondPage.locator('#auth-email').fill(creds.email.toUpperCase())
      await secondPage.locator('#auth-password').fill(creds.password)
      await secondPage.locator('#auth-password-repeat').fill(creds.password)
      await secondPage.getByRole('checkbox').check()
      await secondPage.getByRole('button', { name: 'Załóż konto' }).click()

      await expect(secondPage.getByText('Ten adres e-mail jest już zajęty')).toBeVisible()
      await expect(secondPage.getByRole('heading', { name: 'Witaj w Secret Goals' })).toHaveCount(0)
    } finally {
      await secondContext.close()
    }
  })

  test('błędne dane logowania wyświetlają komunikat błędu bez przejścia dalej', async ({
    page,
  }) => {
    const creds = createTestCredentials('us01-badlogin')
    await registerViaUi(page, creds)

    await navigateToSection(page, 'Profil')
    await page.getByRole('button', { name: 'Wyloguj' }).click()
    await expect(page.getByRole('button', { name: 'Zaloguj się' })).toBeVisible()

    await loginViaUi(page, { email: creds.email, password: 'ZleHaslo999!' })
    await expect(page.getByRole('alert')).toContainText('Nieprawidłowy e-mail lub hasło')
    await expect(page.getByRole('button', { name: 'Zaloguj się' })).toBeVisible()
  })

  test('wylogowanie i ponowne wejście na /cele pokazuje ekran logowania', async ({ page }) => {
    const creds = createTestCredentials('us01-logout')
    await registerViaUi(page, creds)

    await navigateToSection(page, 'Profil')
    await page.getByRole('button', { name: 'Wyloguj' }).click()
    await expect(page.getByRole('button', { name: 'Zaloguj się' })).toBeVisible()

    await page.goto('/cele')
    await expect(page.getByRole('button', { name: 'Zaloguj się' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Witaj w Secret Goals' })).toHaveCount(0)
  })

  test('sc. 2 (zakres bieżącego UI): widoczny anonimowy alias, brak adresu e-mail w treści aplikacji', async ({
    page,
  }) => {
    const creds = createTestCredentials('us01-privacy')
    const alias = await registerViaUi(page, creds)

    await expect(page.locator('body')).toContainText(alias)
    await expect(page.locator('body')).not.toContainText(creds.email)

    await navigateToSection(page, 'Profil')
    await expect(page.getByLabel('Tożsamość')).toContainText(alias)
    await expect(page.locator('body')).not.toContainText(creds.email)
  })

  test('alias zajęty w trakcie rejestracji: komunikat pod aliasem i od razu nowy alias', async ({
    page,
  }) => {
    const creds = createTestCredentials('us01-alias')
    await page.goto('/cele')
    await page.getByRole('tab', { name: 'Rejestracja' }).click()

    const formAlias = page.getByTestId('register-alias')
    await expect(formAlias).toHaveText(ALIAS_PATTERN)
    const takenAlias = (await formAlias.textContent())?.trim() ?? ''

    // Symulujemy wyścig: ktoś zajął alias między losowaniem a wysłaniem formularza
    await page.route('**/api/auth/register', (route) =>
      route.fulfill({
        status: 409,
        json: {
          error: 'Ten alias jest już zajęty',
          fields: { alias: 'Ktoś właśnie zajął ten alias. Wylosuj inny.' },
        },
      })
    )

    await page.locator('#auth-email').fill(creds.email)
    await page.locator('#auth-password').fill(creds.password)
    await page.locator('#auth-password-repeat').fill(creds.password)
    await page.getByRole('checkbox').check()
    await page.getByRole('button', { name: 'Załóż konto' }).click()

    await expect(page.getByText('Ktoś właśnie zajął ten alias. Wylosuj inny.')).toBeVisible()
    await expect(formAlias).toHaveText(ALIAS_PATTERN)
    await expect(formAlias).not.toHaveText(takenAlias)

    // Po zdjęciu blokady rejestracja przechodzi z nowym aliasem
    const newAlias = (await formAlias.textContent())?.trim() ?? ''
    await page.unroute('**/api/auth/register')
    await page.getByRole('button', { name: 'Załóż konto' }).click()
    await expect(page.getByTestId('user-alias')).toHaveText(newAlias)
  })
})
