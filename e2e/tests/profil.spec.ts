import { readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'
import {
  ALIAS_PATTERN,
  createTestCredentials,
  loginViaUi,
  navigateToSection,
  registerViaUi,
} from '../helpers/auth'
import { createGoalViaUi } from '../helpers/goals'

test.describe('Profil', () => {
  test('do profilu prowadzi dokładnie jeden widoczny link', async ({ page }) => {
    const alias = await registerViaUi(page, createTestCredentials('profil-nav'))
    const links = page.locator('a[href="/profil"]:visible')
    await expect(links).toHaveCount(1)
    if ((page.viewportSize()?.width ?? 0) >= 1024) await expect(links).toContainText(alias)
    await links.click()
    await expect(page.getByRole('heading', { name: 'Profil' })).toBeVisible()
  })

  test('zmiana aliasu: losowanie, zapis i nowy alias po odświeżeniu', async ({ page }) => {
    const oldAlias = await registerViaUi(page, createTestCredentials('profil-alias'))
    await navigateToSection(page, 'Profil')

    await page.getByRole('button', { name: 'Losuj nowy alias' }).click()
    const proposal = page.getByTestId('alias-proposal')
    await expect(proposal).toHaveText(ALIAS_PATTERN)
    const first = (await proposal.textContent()) ?? ''
    await page.getByRole('button', { name: 'Losuj inny' }).click()
    await expect(proposal).not.toHaveText(first)
    await expect(page.getByTestId('profile-alias')).toHaveText(oldAlias)

    const chosen = (await proposal.textContent()) ?? ''
    await page.getByRole('button', { name: 'Zapisz alias' }).click()
    await expect(page.getByText('Alias zapisany.')).toBeVisible()
    await page.reload()
    await expect(page.getByTestId('profile-alias')).toHaveText(chosen)
    await expect(page.locator('body')).not.toContainText(oldAlias)
  })

  test('statystyki i ustawienia: wartości z konta, przełącznik zostaje po odświeżeniu', async ({
    page,
  }) => {
    await registerViaUi(page, createTestCredentials('profil-ustawienia'))
    await createGoalViaUi(page, {
      title: 'Cel do statystyk',
      category: 'Sport',
      type: 'Seria dzienna',
      visibility: 'Prywatny',
    })
    await page.getByRole('button', { name: 'Zaliczone na dziś' }).click()
    await expect(page.getByLabel('Historia postępów')).toContainText('Dziś')

    await navigateToSection(page, 'Profil')
    await expect(page.getByLabel('Statystyki')).toContainText('1aktywne cele')
    await expect(page.getByLabel('Statystyki')).toContainText('1 dzieńnajdłuższa seria')
    await expect(page.getByLabel('Aktywność')).toContainText('1 wpis')

    const toggle = page.getByRole('switch', { name: 'Ukryj mnie w „Podobne cele”' })
    await expect(toggle).not.toBeChecked()
    const saved = page.waitForResponse('**/api/profile/settings')
    await toggle.click()
    expect((await saved).status()).toBe(200)
    await page.reload()
    await expect(toggle).toBeChecked()
  })

  test('nieudany zapis ustawienia przywraca przełącznik i pokazuje błąd', async ({ page }) => {
    await registerViaUi(page, createTestCredentials('profil-blad'))
    await navigateToSection(page, 'Profil')
    await page.route('**/api/profile/settings', (route) =>
      route.fulfill({ status: 500, json: { error: 'Błąd' } })
    )
    const toggle = page.getByRole('switch', { name: 'Pokazuj moje kamienie milowe w feedzie' })
    await toggle.click()
    await expect(page.getByRole('alert')).toContainText('Nie udało się zapisać ustawienia')
    await expect(toggle).toBeChecked()
  })

  test('zmiana hasła: błąd przy złym obecnym, potem logowanie nowym', async ({ page }) => {
    const creds = createTestCredentials('profil-haslo')
    await registerViaUi(page, creds)
    await navigateToSection(page, 'Profil')
    await page.getByRole('button', { name: 'Zmień hasło' }).click()

    const newPassword = 'NoweHaslo456!'
    await page.getByLabel('Obecne hasło').fill('zleHaslo1')
    await page.getByLabel('Nowe hasło', { exact: true }).fill(newPassword)
    await page.getByLabel('Powtórz nowe hasło').fill(newPassword)
    await page.getByRole('button', { name: 'Zapisz hasło' }).click()
    await expect(page.getByText('Obecne hasło jest nieprawidłowe')).toBeVisible()

    await page.getByLabel('Obecne hasło').fill(creds.password)
    await page.getByRole('button', { name: 'Zapisz hasło' }).click()
    await expect(page.getByText('Hasło zmienione.')).toBeVisible()

    await page.getByRole('button', { name: 'Wyloguj' }).click()
    await loginViaUi(page, { ...creds, password: newPassword })
    await expect(page.getByRole('heading', { name: 'Witaj w Secret Goals' })).toBeVisible()
  })

  test('kopia danych i dokumenty', async ({ page }) => {
    const creds = createTestCredentials('profil-dane')
    await registerViaUi(page, creds)
    await navigateToSection(page, 'Profil')

    const downloading = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Pobierz moje dane' }).click()
    const download = await downloading
    expect(download.suggestedFilename()).toBe('secret-goals-moje-dane.json')
    const data = JSON.parse(await readFile(await download.path(), 'utf8')) as {
      account: { email: string }
    }
    expect(data.account.email).toBe(creds.email)

    for (const [name, heading] of [
      ['Polityka prywatności', 'Polityka prywatności'],
      ['Regulamin', 'Regulamin'],
    ] as const) {
      const popup = page.waitForEvent('popup')
      await page.getByRole('link', { name }).click()
      const doc = await popup
      await expect(doc.getByRole('heading', { name: heading, level: 1 })).toBeVisible()
      await doc.close()
    }
  })

  test('awaria profilu nie blokuje wylogowania i pozwala ponowić', async ({ page }) => {
    await registerViaUi(page, createTestCredentials('profil-awaria'))
    await page.route('**/api/profile', (route) =>
      route.fulfill({ status: 500, json: { error: 'Błąd' } })
    )
    await navigateToSection(page, 'Profil')
    await expect(page.getByText('Nie udało się wczytać statystyk i ustawień')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Wyloguj' })).toBeEnabled()
    await page.unroute('**/api/profile')
    await page.getByRole('button', { name: 'Spróbuj ponownie' }).click()
    await expect(page.getByLabel('Statystyki')).toBeVisible()
  })
})
