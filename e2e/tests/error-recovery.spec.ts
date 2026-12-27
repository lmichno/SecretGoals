import { expect, test } from '@playwright/test'
import { createTestCredentials, loginViaUi, registerViaUi } from '../helpers/auth'
import { fillAndSubmitGoalWizard, openGoalWizard } from '../helpers/goals'

test.describe('Odporność komunikacji i odzyskiwanie po błędach (ADR-024)', () => {
  test('automatycznie ponawia GET po chwilowym 502 HTML z proxy i wczytuje cele', async ({
    page,
  }) => {
    const creds = createTestCredentials('err-retry-get')
    await registerViaUi(page, creds)

    let goalsAttempts = 0
    await page.route('**/api/goals', async (route) => {
      if (route.request().method() !== 'GET') {
        await route.continue()
        return
      }
      goalsAttempts += 1
      if (goalsAttempts === 1) {
        await route.fulfill({
          status: 502,
          contentType: 'text/html; charset=utf-8',
          body: '<html><body><h1>502 Bad Gateway</h1></body></html>',
        })
        return
      }
      await route.continue()
    })

    await page.reload()

    await expect(page.getByRole('heading', { name: 'Witaj w Secret Goals' })).toBeVisible()
    expect(goalsAttempts).toBe(2)
  })

  test('nie ponawia automatycznie POST i nie pokazuje surowego HTML z 502', async ({ page }) => {
    const creds = createTestCredentials('err-no-retry-post')
    await registerViaUi(page, creds)

    let postAttempts = 0
    await page.route('**/api/goals', async (route) => {
      if (route.request().method() !== 'POST') {
        await route.continue()
        return
      }
      postAttempts += 1
      await route.fulfill({
        status: 502,
        contentType: 'text/html; charset=utf-8',
        body: '<html><body><h1>502 Bad Gateway</h1><p>Caddy upstream error</p></body></html>',
      })
    })

    await openGoalWizard(page)
    const dialog = page.getByRole('dialog', { name: 'Nowy cel' })
    await fillAndSubmitGoalWizard(page, { title: 'Testowy cel bez duplikatu' })

    await expect(dialog).toBeVisible()
    const alert = dialog.getByRole('alert')
    await expect(alert).toContainText('Nie udało się zapisać celu')
    await expect(alert).toContainText('Wpisane dane zostały w formularzu.')
    await expect(dialog.getByText('Testowy cel bez duplikatu', { exact: true })).toBeVisible()
    await expect(dialog).not.toContainText('<html>')
    await expect(dialog).not.toContainText('502 Bad Gateway')
    expect(postAttempts).toBe(1)
  })

  test('zamienia odpowiedź HTML 502 z proxy na czytelny komunikat błędu serwera', async ({
    page,
  }) => {
    await page.goto('/cele')
    await expect(page.getByRole('button', { name: 'Zaloguj się' })).toBeVisible()

    let loginAttempts = 0
    await page.route('**/api/auth/login', async (route) => {
      loginAttempts += 1
      await route.fulfill({
        status: 502,
        contentType: 'text/html; charset=utf-8',
        body: '<html><body><h1>502 Bad Gateway</h1><p>Caddy upstream error</p></body></html>',
      })
    })

    await loginViaUi(page, { email: 'test@example.com', password: 'Haslo123!' })

    const alert = page.getByRole('alert')
    await expect(alert).toContainText('Wystąpił błąd serwera. Spróbuj ponownie później.')
    await expect(alert).not.toContainText('<html>')
    await expect(alert).not.toContainText('502 Bad Gateway')
    expect(loginAttempts).toBe(1)
  })

  test('bezpiecznie obsługuje ucięty JSON bez surowego SyntaxError', async ({ page }) => {
    const creds = createTestCredentials('err-bad-json')
    await registerViaUi(page, creds)

    await page.route('**/api/goals', async (route) => {
      if (route.request().method() !== 'POST') {
        await route.continue()
        return
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: '{"id": "uciny-json',
      })
    })

    await openGoalWizard(page)
    const dialog = page.getByRole('dialog', { name: 'Nowy cel' })
    await fillAndSubmitGoalWizard(page, { title: 'Cel z uciętym JSON' })

    await expect(dialog).toBeVisible()
    await expect(
      dialog.getByText('Otrzymano niepoprawną odpowiedź z serwera. Spróbuj ponownie.')
    ).toBeVisible()
    await expect(dialog).not.toContainText('SyntaxError')
  })

  test('pokazuje baner trybu offline po utracie sieci i ukrywa go po powrocie połączenia', async ({
    context,
    page,
  }) => {
    const creds = createTestCredentials('err-offline-banner')
    await registerViaUi(page, creds)

    const banner = page.getByText(
      'Brak połączenia z internetem. Sprawdź sieć — nowe zmiany mogą się nie zapisać.'
    )
    await expect(banner).toBeHidden()

    await context.setOffline(true)
    await expect(banner).toBeVisible()

    await context.setOffline(false)
    await expect(banner).toBeHidden()
  })
})
