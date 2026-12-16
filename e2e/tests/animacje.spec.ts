import { expect, test } from '@playwright/test'
import { celebrationCanvas } from '../helpers/animations'
import { createTestCredentials, navigateToSection, registerViaUi } from '../helpers/auth'
import { getTodayWarsaw, setGoalCreatedAtInDb, shiftDay } from '../helpers/db'
import { createGoalViaUi, openAddGoalModal, selectGoalInSwitcher } from '../helpers/goals'

test.use({ reducedMotion: 'no-preference' })

test.describe('Animacje, przejścia i nagrody', () => {
  test('zmiana „Ogranicz ruch” w trakcie działania wyłącza cząsteczki', async ({ page }) => {
    const creds = createTestCredentials('anim-reduce')
    await registerViaUi(page, creds)

    await createGoalViaUi(page, {
      title: 'Spokojny wieczór',
      category: 'Zdrowie',
      type: 'Seria dzienna',
      visibility: 'Prywatny',
    })

    await page.emulateMedia({ reducedMotion: 'reduce' })

    const progressCard = page.getByLabel('Aktualizacja postępu')
    await progressCard.getByRole('button', { name: 'Zaliczone na dziś' }).click()

    await expect(progressCard.getByRole('button', { name: 'Dzień 1 zaliczony' })).toBeDisabled()
    await expect(celebrationCanvas(page)).toHaveCount(0)
  })

  test('zaliczenie dnia: cząsteczki pojawiają się i znikają, przycisk w stanie zaliczonym', async ({
    page,
  }) => {
    const creds = createTestCredentials('anim-day')
    await registerViaUi(page, creds)

    await createGoalViaUi(page, {
      title: 'Czytanie rano',
      category: 'Kariera',
      type: 'Seria dzienna',
      visibility: 'Prywatny',
    })

    const progressCard = page.getByLabel('Aktualizacja postępu')
    await progressCard.getByRole('button', { name: 'Zaliczone na dziś' }).click()

    await expect(celebrationCanvas(page)).toHaveCount(1)
    await expect(progressCard.getByRole('button', { name: 'Dzień 1 zaliczony' })).toBeDisabled()
    await expect(progressCard).toContainText('Dzień zapisany. Wróć jutro, żeby przedłużyć serię.')
    await expect(progressCard.locator('#sg-progress-note')).toHaveCount(0)
    await expect(celebrationCanvas(page)).toHaveCount(0)
  })

  test('potknięcie nie odpala cząsteczek', async ({ page }) => {
    const creds = createTestCredentials('anim-slip')
    await registerViaUi(page, creds)

    await createGoalViaUi(page, {
      title: 'Bez cukru',
      category: 'Zdrowie',
      type: 'Seria dzienna',
      visibility: 'Prywatny',
    })

    const progressCard = page.getByLabel('Aktualizacja postępu')
    await progressCard.getByRole('button', { name: 'Potknięcie' }).click()

    await expect(
      progressCard.getByRole('button', { name: 'Dziś zapisano potknięcie' })
    ).toBeDisabled()
    await expect(celebrationCanvas(page)).toHaveCount(0)
  })

  test('zaległy dzień: zielony ptaszek, potem wiersz znika', async ({ page }) => {
    const creds = createTestCredentials('anim-backfill')
    const yesterday = shiftDay(getTodayWarsaw(), -1)
    await registerViaUi(page, creds)

    await createGoalViaUi(page, {
      title: 'Nauka słówek',
      category: 'Kariera',
      type: 'Seria dzienna',
      visibility: 'Prywatny',
    })

    await setGoalCreatedAtInDb(creds.email, 'Nauka słówek', yesterday)
    await page.reload()

    const progressCard = page.getByLabel('Aktualizacja postępu')
    await expect(progressCard).toContainText('Wczoraj nie zaznaczyłeś. Było zaliczone?')
    await progressCard.getByRole('button', { name: 'Tak, zaliczone' }).click()

    await expect(progressCard.getByRole('button', { name: 'Tak, zaliczone' })).toBeDisabled()
    await expect(celebrationCanvas(page)).toHaveCount(1)
    await expect(progressCard).not.toContainText('Wczoraj nie zaznaczyłeś. Było zaliczone?')
    await expect(celebrationCanvas(page)).toHaveCount(0)
  })

  test('podwójne kliknięcie zapisuje jeden dzień', async ({ page }) => {
    const creds = createTestCredentials('anim-dblclick')
    await registerViaUi(page, creds)

    await createGoalViaUi(page, {
      title: 'Spacer po pracy',
      category: 'Sport',
      type: 'Seria dzienna',
      visibility: 'Prywatny',
    })

    const progressCard = page.getByLabel('Aktualizacja postępu')
    await progressCard.getByRole('button', { name: 'Zaliczone na dziś' }).dblclick()

    await expect(progressCard.getByRole('button', { name: 'Dzień 1 zaliczony' })).toBeDisabled()
    await expect(page.getByLabel('Historia postępów').getByText('Dzień zaliczony')).toHaveCount(1)
  })

  test('Cofnij w trakcie animacji przywraca przyciski', async ({ page }) => {
    const creds = createTestCredentials('anim-undo')
    await registerViaUi(page, creds)

    await createGoalViaUi(page, {
      title: 'Rozciąganie',
      category: 'Sport',
      type: 'Seria dzienna',
      visibility: 'Prywatny',
    })

    const progressCard = page.getByLabel('Aktualizacja postępu')
    await progressCard.getByRole('button', { name: 'Zaliczone na dziś' }).click()

    await page.getByRole('status').getByRole('button', { name: 'Cofnij' }).click()

    await expect(progressCard.getByRole('button', { name: 'Zaliczone na dziś' })).toBeEnabled()
    await expect(progressCard.locator('#sg-progress-note')).toBeVisible()
  })

  test('błąd zapisu: brak cząsteczek, jest komunikat błędu', async ({ page }) => {
    const creds = createTestCredentials('anim-error')
    await registerViaUi(page, creds)

    await createGoalViaUi(page, {
      title: 'Poranny bieg',
      category: 'Sport',
      type: 'Seria dzienna',
      visibility: 'Prywatny',
    })

    await page.route('**/api/goals/*/progress', (route) =>
      route.request().method() === 'POST'
        ? route.fulfill({
            status: 500,
            contentType: 'application/json',
            body: JSON.stringify({ error: 'Błąd serwera' }),
          })
        : route.continue()
    )

    const progressCard = page.getByLabel('Aktualizacja postępu')
    await progressCard.getByRole('button', { name: 'Zaliczone na dziś' }).click()

    await expect(page.getByRole('alert')).toBeVisible()
    await expect(celebrationCanvas(page)).toHaveCount(0)
  })

  test('przełączenie celu w trakcie przytrzymania zaległego dnia nie sypie błędami', async ({
    page,
  }) => {
    const creds = createTestCredentials('anim-switch-hold')
    const yesterday = shiftDay(getTodayWarsaw(), -1)
    await registerViaUi(page, creds)

    await createGoalViaUi(page, {
      title: 'Cel pierwszy',
      category: 'Zdrowie',
      type: 'Seria dzienna',
      visibility: 'Prywatny',
    })
    await createGoalViaUi(page, {
      title: 'Cel drugi',
      category: 'Sport',
      type: 'Seria dzienna',
      visibility: 'Prywatny',
    })

    await setGoalCreatedAtInDb(creds.email, 'Cel pierwszy', yesterday)
    await page.reload()

    await selectGoalInSwitcher(page, 'Cel pierwszy')
    const progressCard = page.getByLabel('Aktualizacja postępu')
    await expect(progressCard).toContainText('Wczoraj nie zaznaczyłeś. Było zaliczone?')

    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text())
    })

    await progressCard.getByRole('button', { name: 'Tak, zaliczone' }).click()
    await page
      .getByRole('navigation', { name: 'Twoje cele' })
      .locator('button[title="Cel drugi"]')
      .click()

    await expect(page.getByLabel('Wybrany cel')).toContainText('Cel drugi')
    await expect(celebrationCanvas(page)).toHaveCount(0)
    expect(errors).toEqual([])
  })

  test('modal „Nowy cel” otwiera się i zamyka z animacją', async ({ page }) => {
    const creds = createTestCredentials('anim-modal')
    await registerViaUi(page, creds)

    await openAddGoalModal(page)
    await page
      .getByRole('dialog', { name: 'Nowy cel' })
      .getByRole('button', { name: 'Zamknij formularz' })
      .click()

    await expect(page.getByRole('dialog', { name: 'Nowy cel' })).toHaveCount(0)
  })

  test('kamień milowy 50%: średni wybuch, ukończenie 100%: konfetti', async ({ page }) => {
    const creds = createTestCredentials('anim-milestone')
    await registerViaUi(page, creds)

    await createGoalViaUi(page, {
      title: 'Fundusz awaryjny',
      category: 'Finanse',
      type: 'Cel kwotowy',
      targetValue: '1000',
      visibility: 'Prywatny',
    })

    const progressCard = page.getByLabel('Aktualizacja postępu')
    await progressCard.getByRole('button', { name: '+500 zł' }).click()

    const milestoneDialog = page.getByRole('dialog', { name: '50% celu osiągnięte' })
    await expect(milestoneDialog).toBeVisible()
    await expect(celebrationCanvas(page)).toHaveCount(1)

    await milestoneDialog.getByRole('button', { name: 'Zamknij', exact: true }).click()
    await expect(milestoneDialog).toHaveCount(0)
    await expect(celebrationCanvas(page)).toHaveCount(0)

    await progressCard.getByRole('button', { name: '+500 zł' }).click()

    const completedDialog = page.getByRole('dialog', { name: 'Cel osiągnięty' })
    await expect(completedDialog).toBeVisible()
    await expect(celebrationCanvas(page)).toHaveCount(1)
    await expect(celebrationCanvas(page)).toHaveCount(0)
  })

  test('nowy toast zastępuje stary bez dublowania', async ({ page }) => {
    const creds = createTestCredentials('anim-toast')
    await registerViaUi(page, creds)

    await createGoalViaUi(page, {
      title: 'Treningi w tygodniu',
      category: 'Sport',
      type: 'Licznik tygodniowy',
      targetValue: '3',
      visibility: 'Prywatny',
    })

    const progressCard = page.getByLabel('Aktualizacja postępu')
    await progressCard.getByRole('button', { name: '+1' }).click()
    await expect(progressCard).toContainText('1/3')
    await expect(page.getByRole('status')).toHaveCount(1)

    await progressCard.getByRole('button', { name: '+1' }).click()
    expect(await page.getByRole('status').count()).toBeLessThanOrEqual(1)
    await expect(page.getByRole('status')).toHaveCount(1)
    await expect(page.getByRole('status')).toContainText('2/3')
  })

  test('przełączanie celów: zawsze najwyżej jedna karta „Wybrany cel”', async ({ page }) => {
    const creds = createTestCredentials('anim-switch')
    await registerViaUi(page, creds)

    await createGoalViaUi(page, {
      title: 'Pierwszy cel',
      category: 'Zdrowie',
      type: 'Seria dzienna',
      visibility: 'Prywatny',
    })
    await createGoalViaUi(page, {
      title: 'Drugi cel',
      category: 'Sport',
      type: 'Seria dzienna',
      visibility: 'Prywatny',
    })

    await page
      .getByRole('navigation', { name: 'Twoje cele' })
      .locator('button[title="Pierwszy cel"]')
      .click()

    expect(await page.getByLabel('Wybrany cel').count()).toBeLessThanOrEqual(1)
    await expect(page.getByLabel('Wybrany cel')).toContainText('Pierwszy cel')
    await expect(page.getByLabel('Wybrany cel')).toHaveCount(1)
  })

  test('nawigacja Cele → Profil → Cele działa z przejściem', async ({ page }) => {
    const creds = createTestCredentials('anim-nav')
    await registerViaUi(page, creds)

    await createGoalViaUi(page, {
      title: 'Cel do nawigacji',
      category: 'Kariera',
      type: 'Seria dzienna',
      visibility: 'Prywatny',
    })

    await navigateToSection(page, 'Profil')
    await expect(page.getByRole('heading', { name: 'Profil' })).toBeVisible()

    await navigateToSection(page, 'Cele')
    await expect(page.getByLabel('Wybrany cel')).toContainText('Cel do nawigacji')
  })

  test('nowy wpis pojawia się w historii, usunięty znika', async ({ page }) => {
    const creds = createTestCredentials('anim-history')
    await registerViaUi(page, creds)

    await createGoalViaUi(page, {
      title: 'Treningi siłowe',
      category: 'Sport',
      type: 'Licznik tygodniowy',
      targetValue: '3',
      visibility: 'Prywatny',
    })

    const progressCard = page.getByLabel('Aktualizacja postępu')
    const historyCard = page.getByLabel('Historia postępów')

    await progressCard.getByRole('button', { name: '+1' }).click()
    await expect(historyCard).toContainText('Zaliczone (+1)')

    await historyCard.getByRole('button', { name: /Usuń wpis: Zaliczone \(\+1\)/ }).click()
    await historyCard.getByRole('button', { name: 'Usuń wpis', exact: true }).click()

    await expect(historyCard).toContainText('Brak zapisanych wpisów')
  })
})
