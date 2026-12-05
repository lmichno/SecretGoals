import { expect, test } from '@playwright/test'
import { createTestCredentials, registerViaUi } from '../helpers/auth'
import { formatTargetDatePl, getTodayWarsaw, shiftDay } from '../helpers/db'
import {
  createGoalViaUi,
  fillAndSubmitGoalModal,
  openAddGoalModal,
  selectGoalInSwitcher,
} from '../helpers/goals'

test.describe('US02 – Dodawanie celów, walidacja i limit aktywnych celów', () => {
  test('sc. 1: dodanie celu z nazwą, opisem, kategorią, terminem i widocznością zapisuje go na liście', async ({
    page,
  }) => {
    const creds = createTestCredentials('us02-create')
    const deadline = shiftDay(getTodayWarsaw(), 45)
    await registerViaUi(page, creds)

    await createGoalViaUi(page, {
      title: 'Nauka hiszpańskiego',
      description: 'Codziennie 20 minut słówek i słuchania.',
      category: 'Kariera',
      type: 'Seria dzienna',
      targetDate: deadline,
      visibility: 'Prywatny',
    })

    const goalCard = page.getByLabel('Wybrany cel')
    await expect(goalCard).toContainText('Nauka hiszpańskiego')
    await expect(goalCard).toContainText('Codziennie 20 minut słówek i słuchania.')
    await expect(goalCard).toContainText('Kariera')
    await expect(goalCard).toContainText('Prywatny')
    await expect(goalCard).toContainText(`Termin: ${formatTargetDatePl(deadline)}.`)

    // Cel zostaje na liście po odświeżeniu strony
    await page.reload()
    await expect(
      page
        .getByRole('navigation', { name: 'Twoje cele' })
        .locator('button[title="Nauka hiszpańskiego"]')
    ).toBeVisible()
    await expect(goalCard).toContainText('Nauka hiszpańskiego')
  })

  test('sc. 2: próba zapisu bez nazwy wyświetla „Podaj nazwę celu”, zostawia formularz otwarty i nie zapisuje celu', async ({
    page,
  }) => {
    const creds = createTestCredentials('us02-empty')
    await registerViaUi(page, creds)

    await openAddGoalModal(page)
    const dialog = page.getByRole('dialog', { name: 'Nowy cel' })
    await dialog.locator('#sg-gdesc').fill('Opis bez nazwy celu')
    await dialog.getByRole('button', { name: 'Utwórz cel' }).click()

    await expect(dialog).toBeVisible()
    await expect(dialog.getByText('Podaj nazwę celu')).toBeVisible()

    // Po zamknięciu formularza cel nie istnieje na koncie (także po odświeżeniu)
    await dialog.getByRole('button', { name: 'Anuluj' }).click()
    await expect(dialog).toBeHidden()
    await expect(page.getByRole('heading', { name: 'Witaj w Secret Goals' })).toBeVisible()

    await page.reload()
    await expect(page.getByRole('heading', { name: 'Witaj w Secret Goals' })).toBeVisible()
  })

  test('walidacja pól warunkowych dla celu kwotowego i licznika tygodniowego', async ({ page }) => {
    const creds = createTestCredentials('us02-types')
    await registerViaUi(page, creds)

    await openAddGoalModal(page)
    const dialog = page.getByRole('dialog', { name: 'Nowy cel' })

    // Cel kwotowy z kwotą 0
    await fillAndSubmitGoalModal(page, {
      title: 'Spłata karty',
      type: 'Cel kwotowy',
      targetValue: '0',
    })
    await expect(dialog).toBeVisible()
    await expect(dialog.getByText('Podaj kwotę większą od zera')).toBeVisible()

    // Licznik tygodniowy z wartością spoza zakresu 1–7
    await fillAndSubmitGoalModal(page, {
      title: 'Siłownia',
      type: 'Licznik tygodniowy',
      targetValue: '9',
    })
    await expect(dialog).toBeVisible()
    await expect(dialog.getByText('Podaj liczbę od 1 do 7')).toBeVisible()
  })

  test('limit 5 aktywnych celów blokuje szósty cel i odblokowuje go po archiwizacji', async ({
    page,
  }) => {
    const creds = createTestCredentials('us02-limit')
    await registerViaUi(page, creds)

    for (let i = 1; i <= 5; i += 1) {
      await createGoalViaUi(page, {
        title: `Cel aktywny ${i}`,
        type: 'Seria dzienna',
      })
    }

    // Próba utworzenia 6. aktywnego celu
    await openAddGoalModal(page)
    await fillAndSubmitGoalModal(page, {
      title: 'Szósty cel ponad limit',
      type: 'Seria dzienna',
    })

    const dialog = page.getByRole('dialog', { name: 'Nowy cel' })
    await expect(dialog).toBeVisible()
    await expect(dialog.getByRole('alert')).toContainText('Możesz mieć najwyżej 5 aktywnych celów')

    await dialog.getByRole('button', { name: 'Anuluj' }).click()
    await expect(dialog).toBeHidden()

    // Archiwizacja jednego celu zwalnia miejsce na szósty cel
    await selectGoalInSwitcher(page, 'Cel aktywny 1')
    const goalCard = page.getByLabel('Wybrany cel')
    await goalCard.getByRole('button', { name: 'Zarchiwizuj cel' }).click()
    await goalCard.getByRole('button', { name: 'Tak, zarchiwizuj' }).click()
    await expect(page.getByRole('status')).toContainText('Cel został zarchiwizowany.')

    await createGoalViaUi(page, {
      title: 'Szósty cel po zwolnieniu miejsca',
      type: 'Seria dzienna',
    })
    await expect(
      page
        .getByRole('navigation', { name: 'Twoje cele' })
        .locator('button[title="Szósty cel po zwolnieniu miejsca"]')
    ).toBeVisible()
  })
})
