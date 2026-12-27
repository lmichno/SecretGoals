import { expect, test } from '@playwright/test'
import { createTestCredentials, registerViaUi } from '../helpers/auth'
import { formatTargetDatePl, getTodayWarsaw, shiftDay } from '../helpers/db'
import {
  createGoalViaUi,
  fillGoalWizard,
  goalWizard,
  goToNextStep,
  openGoalWizard,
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

  test('sc. 2: próba przejścia dalej bez nazwy wyświetla „Podaj nazwę celu” i nie zapisuje celu', async ({
    page,
  }) => {
    const creds = createTestCredentials('us02-empty')
    await registerViaUi(page, creds)

    await openGoalWizard(page)
    const wizard = goalWizard(page)

    // Kategoria też jest wymagana, bo od niej zależą podpowiedzi
    await wizard.getByRole('button', { name: 'Dalej' }).click()
    await expect(wizard.getByText('Wybierz kategorię')).toBeVisible()
    await wizard.getByRole('radio', { name: 'Sport' }).check({ force: true })
    await goToNextStep(page, 2)

    await wizard.getByRole('button', { name: 'Dalej' }).click()
    await expect(wizard.getByText('Podaj nazwę celu')).toBeVisible()
    await expect(wizard.getByText('Krok 2 z 6')).toBeVisible()

    // Wyjście z wpisanymi danymi wymaga potwierdzenia; „Zostań” wraca do kreatora
    await wizard.getByRole('button', { name: 'Zamknij kreator' }).click()
    await wizard.getByRole('button', { name: 'Zostań' }).click()
    await expect(wizard.getByText('Krok 2 z 6')).toBeVisible()
    await page.keyboard.press('Escape')
    await wizard.getByRole('button', { name: 'Porzuć' }).click()
    await expect(wizard).toBeHidden()
    await expect(page).toHaveURL(/\/cele$/)
    await expect(page.getByRole('heading', { name: 'Witaj w Secret Goals' })).toBeVisible()

    await page.reload()
    await expect(page.getByRole('heading', { name: 'Witaj w Secret Goals' })).toBeVisible()
  })

  test('walidacja kwoty i wybór liczby razy w tygodniu', async ({ page }) => {
    const creds = createTestCredentials('us02-types')
    await registerViaUi(page, creds)

    await openGoalWizard(page)
    const wizard = goalWizard(page)
    await wizard.getByRole('radio', { name: 'Inne' }).check({ force: true })
    await goToNextStep(page, 2)
    await wizard.locator('#sg-gname').fill('Własny cel')
    await goToNextStep(page, 3)

    await wizard.getByRole('radio', { name: 'Cel kwotowy' }).check({ force: true })
    await wizard.locator('#sg-gtarget').fill('0')
    await wizard.getByRole('button', { name: 'Dalej' }).click()
    await expect(wizard.getByText('Podaj kwotę większą od zera')).toBeVisible()
    await expect(wizard.locator('#sg-gtarget')).toBeFocused()

    await wizard.getByRole('radio', { name: 'Licznik tygodniowy' }).check({ force: true })
    await expect(wizard.getByRole('radio', { name: '3', exact: true })).toBeChecked()
    await wizard.getByRole('radio', { name: '7', exact: true }).check({ force: true })
    await goToNextStep(page, 4)
  })

  test('kreator podpowiada nazwę, sposób liczenia i tempo do terminu', async ({ page }) => {
    const creds = createTestCredentials('us02-hints')
    await registerViaUi(page, creds)

    await openGoalWizard(page)
    const wizard = goalWizard(page)
    await wizard.getByRole('radio', { name: 'Sport' }).check({ force: true })
    await goToNextStep(page, 2)
    await wizard.getByRole('button', { name: 'Basen' }).click()
    await expect(wizard.locator('#sg-gname')).toHaveValue('Basen')
    await goToNextStep(page, 3)
    await expect(wizard.getByRole('radio', { name: 'Licznik tygodniowy' })).toBeChecked()
    await expect(wizard.getByRole('radio', { name: '2', exact: true })).toBeChecked()

    // Konkret wpisany w nazwie wygrywa z podpowiedzią kategorii
    await wizard.getByRole('button', { name: 'Wróć' }).click()
    await wizard.locator('#sg-gname').fill('Rower za 3 000 zł')
    await goToNextStep(page, 3)
    await expect(wizard.getByRole('radio', { name: 'Cel kwotowy' })).toBeChecked()
    await expect(wizard.locator('#sg-gtarget')).toHaveValue('3000')
    await goToNextStep(page, 4)

    await wizard.getByRole('button', { name: '3 miesiące' }).click()
    await expect(wizard.getByText('Wychodzi około 1 015 zł miesięcznie.')).toBeVisible()
  })

  test('„wstecz” przeglądarki cofa o krok, a poprawka z podsumowania wraca do podsumowania', async ({
    page,
  }) => {
    const creds = createTestCredentials('us02-nav')
    await registerViaUi(page, creds)

    await openGoalWizard(page)
    const wizard = goalWizard(page)
    await fillGoalWizard(page, { title: 'Czytanie', category: 'Inne' })

    await page.goBack()
    await expect(wizard.getByText('Krok 5 z 6')).toBeVisible()
    await goToNextStep(page, 6)

    await wizard.getByRole('button', { name: 'Zmień: Nazwa' }).click()
    await wizard.locator('#sg-gname').fill('Czytanie przed snem')
    await wizard.getByRole('button', { name: 'Zapisz zmianę' }).click()
    await expect(wizard.getByText('Krok 6 z 6')).toBeVisible()

    await wizard.getByRole('button', { name: 'Utwórz cel' }).click()
    await expect(wizard).toBeHidden()
    await expect(page).toHaveURL(/\/cele$/)
    await expect(
      page.getByLabel('Wybrany cel').getByRole('heading', { name: 'Czytanie przed snem' })
    ).toBeVisible()
  })

  test('odświeżenie w środku kreatora wraca do pierwszego kroku', async ({ page }) => {
    const creds = createTestCredentials('us02-reload')
    await registerViaUi(page, creds)

    await openGoalWizard(page)
    const wizard = goalWizard(page)
    await wizard.getByRole('radio', { name: 'Inne' }).check({ force: true })
    await goToNextStep(page, 2)
    await page.reload()

    await expect(wizard.getByText('Krok 1 z 6')).toBeVisible()
    await wizard.getByRole('button', { name: 'Zamknij kreator' }).click()
    await expect(wizard).toBeHidden()
    await expect(page).toHaveURL(/\/cele$/)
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

    // Przy komplecie celów kreator mówi o limicie od razu, zamiast po wypełnieniu wszystkiego
    await openGoalWizard(page)
    const wizard = goalWizard(page)
    await expect(wizard.getByRole('heading', { name: 'Masz już 5 aktywnych celów' })).toBeVisible()
    await wizard.getByRole('button', { name: 'Wróć do celów' }).click()
    await expect(wizard).toBeHidden()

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
