import { expect, test } from '@playwright/test'

// ADR-016: serwer E2E nie ma GOOGLE_CLIENT_ID, więc sprawdzamy tryb „przycisk jest, ale nie działa”
test.describe('Logowanie przez Google bez konfiguracji', () => {
  test('przycisk jest widoczny i pokazuje informację zamiast błędu', async ({ page }) => {
    const pageErrors: Error[] = []
    page.on('pageerror', (err) => pageErrors.push(err))

    await page.goto('/cele')
    const googleButton = page.getByRole('button', { name: 'Kontynuuj z Google' })
    await expect(googleButton).toBeVisible()

    await googleButton.click()
    await expect(page.getByText('Logowanie przez Google jest chwilowo niedostępne')).toBeVisible()
    await expect(page).toHaveURL(/\/cele$/)

    await page.getByRole('tab', { name: 'Rejestracja' }).click()
    await expect(page.getByRole('button', { name: 'Kontynuuj z Google' })).toBeVisible()
    expect(pageErrors).toEqual([])
  })

  test('bezpośrednie wejście na /api/auth/google wraca na logowanie z informacją', async ({
    page,
  }) => {
    await page.goto('/api/auth/google')

    await expect(page.getByText('Logowanie przez Google jest chwilowo niedostępne')).toBeVisible()
    await expect(page).not.toHaveURL(/google=/)
  })

  test('nieudany powrót z Google pokazuje komunikat błędu', async ({ page }) => {
    await page.goto('/?google=blad')

    await expect(page.getByRole('alert')).toContainText('Nie udało się zalogować przez Google')
    await expect(page).not.toHaveURL(/google=/)
  })
})
