import { expect, test } from '@playwright/test'
import { createTestCredentials, registerViaUi } from '../helpers/auth'
import {
  getTodayWarsaw,
  setGoalCreatedAtInDb,
  setGoalTargetDateInDb,
  shiftDay,
} from '../helpers/db'
import { createGoalViaUi } from '../helpers/goals'

test.describe('US03 – Aktualizowanie postępów, historia, kamienie milowe i termin', () => {
  test('sc. 1 i 2: seria dzienna — potknięcie, usunięcie z historii i zaliczenie dnia z notatką', async ({
    page,
  }) => {
    const creds = createTestCredentials('us03-streak')
    await registerViaUi(page, creds)

    await createGoalViaUi(page, {
      title: 'Medytacja rano',
      category: 'Zdrowie',
      type: 'Seria dzienna',
      visibility: 'Publiczny',
    })

    const progressCard = page.getByLabel('Aktualizacja postępu')
    const historyCard = page.getByLabel('Historia postępów')

    // Zapis potknięcia na dziś
    await progressCard.locator('#sg-progress-note').fill('Zaspałem, jutro wracam do rutyny')
    await progressCard.getByRole('button', { name: 'Potknięcie' }).click()

    await expect(
      progressCard.getByRole('button', { name: 'Dziś zapisano potknięcie' })
    ).toBeDisabled()
    await expect(
      progressCard.getByRole('button', { name: 'Potknięcie', exact: true })
    ).toBeDisabled()
    await expect(historyCard).toContainText('Potknięcie')
    await expect(historyCard).toContainText('Zaspałem, jutro wracam do rutyny')

    // Usunięcie wpisu bezpośrednio z historii (z potwierdzeniem) odblokowuje dzisiejsze przyciski
    await historyCard.getByRole('button', { name: /Usuń wpis: Potknięcie/ }).click()
    await historyCard.getByRole('button', { name: 'Usuń wpis', exact: true }).click()
    await expect(historyCard).toContainText('Brak zapisanych wpisów')
    await expect(progressCard.getByRole('button', { name: 'Zaliczone na dziś' })).toBeEnabled()

    // Zaliczenie dnia z notatką
    await progressCard.locator('#sg-progress-note').fill('15 minut spokojnego oddechu')
    await progressCard.getByRole('button', { name: 'Zaliczone na dziś' }).click()

    await expect(progressCard.getByRole('button', { name: 'Dzień 1 zaliczony' })).toBeDisabled()
    await expect(historyCard).toContainText('Dzień zaliczony')
    await expect(historyCard).toContainText('15 minut spokojnego oddechu')
  })

  test('cel kwotowy: walidacja własnej kwoty, automatyczne ukończenie 100% i ponowne otwarcie po cofnięciu wpłaty', async ({
    page,
  }) => {
    const creds = createTestCredentials('us03-amount')
    await registerViaUi(page, creds)

    await createGoalViaUi(page, {
      title: 'Rower na wiosnę',
      category: 'Finanse',
      type: 'Cel kwotowy',
      targetValue: '600',
      visibility: 'Prywatny',
    })

    const goalCard = page.getByLabel('Wybrany cel')
    const progressCard = page.getByLabel('Aktualizacja postępu')
    const historyCard = page.getByLabel('Historia postępów')

    // Walidacja błędnej kwoty w modalu „Inna kwota”
    await progressCard.getByRole('button', { name: 'Inna kwota' }).click()
    const amountDialog = page.getByRole('dialog', { name: 'Inna kwota' })
    await amountDialog.locator('#sg-custom-amount').fill('0')
    await amountDialog.getByRole('button', { name: 'Dodaj wpłatę' }).click()
    await expect(amountDialog.getByText('Podaj kwotę większą od 0 zł')).toBeVisible()

    // Poprawna wpłata 600 zł kończy cel automatycznie (100%)
    await amountDialog.locator('#sg-custom-amount').fill('600')
    await amountDialog.getByRole('button', { name: 'Dodaj wpłatę' }).click()
    await expect(amountDialog).toBeHidden()

    const completedDialog = page.getByRole('dialog', { name: 'Cel osiągnięty' })
    await expect(completedDialog).toBeVisible()
    await completedDialog.getByRole('button', { name: 'Zamknij', exact: true }).click()
    await expect(completedDialog).toBeHidden()

    await expect(goalCard).toContainText('Ukończony')
    await expect(page.getByLabel('Status celu')).toContainText('Cel zakończony')

    // Usunięcie wpłaty z historii (z potwierdzeniem) ponownie otwiera cel ukończony automatycznie
    await historyCard.getByRole('button', { name: /Usuń wpis: \+600 zł/ }).click()
    await historyCard.getByRole('button', { name: 'Usuń wpis', exact: true }).click()
    await expect(goalCard).not.toContainText('Ukończony')
    await expect(page.getByLabel('Aktualizacja postępu')).toBeVisible()
    await expect(goalCard).toContainText('0%')
  })

  test('uzupełnianie zapomnianego dnia (backfill) zwiększa serię i usuwa pytanie z karty', async ({
    page,
  }) => {
    const creds = createTestCredentials('us03-backfill')
    const today = getTodayWarsaw()
    const yesterday = shiftDay(today, -1)
    await registerViaUi(page, creds)

    await createGoalViaUi(page, {
      title: 'Czytanie przed snem',
      category: 'Inne',
      type: 'Seria dzienna',
      visibility: 'Prywatny',
    })

    // Cofamy datę utworzenia celu o 1 dzień w bazie testowej E2E, aby pojawił się backfill za wczoraj
    await setGoalCreatedAtInDb(creds.email, 'Czytanie przed snem', yesterday)
    await page.reload()

    const progressCard = page.getByLabel('Aktualizacja postępu')
    const goalCard = page.getByLabel('Wybrany cel')

    await expect(progressCard).toContainText('Wczoraj nie zaznaczyłeś. Było zaliczone?')
    await progressCard.getByRole('button', { name: 'Tak, zaliczone' }).click()

    await expect(progressCard).not.toContainText('Wczoraj nie zaznaczyłeś. Było zaliczone?')
    await expect(goalCard).toContainText(/(?:^|\D)1\s*dzień z rzędu/)
    await expect(goalCard).toContainText('1 / 7 dni do kamienia milowego')
    await expect(page.getByLabel('Historia postępów')).toContainText('Wczoraj')
  })

  test('decyzja po minięciu terminu (DeadlineBanner): przedłużenie terminu i ręczne zakończenie celu', async ({
    page,
  }) => {
    const creds = createTestCredentials('us03-deadline')
    const today = getTodayWarsaw()
    const yesterday = shiftDay(today, -1)
    const nextMonth = shiftDay(today, 30)
    await registerViaUi(page, creds)

    await createGoalViaUi(page, {
      title: 'Kurs TypeScript',
      category: 'Kariera',
      type: 'Seria dzienna',
      targetDate: nextMonth,
      visibility: 'Prywatny',
    })

    // Ustawiamy termin na wczoraj, aby wywołać DeadlineBanner
    await setGoalTargetDateInDb(creds.email, 'Kurs TypeScript', yesterday)
    await page.reload()

    const deadlineBanner = page.getByLabel('Decyzja po terminie celu')
    await expect(deadlineBanner).toBeVisible()
    await expect(deadlineBanner).toContainText('Minął zaplanowany termin')

    // Ścieżka 1: przedłużenie terminu ukrywa baner
    await deadlineBanner.getByRole('button', { name: 'Przedłuż termin' }).click()
    await deadlineBanner.locator('#sg-extend-deadline').fill(nextMonth)
    await deadlineBanner.getByRole('button', { name: 'Zapisz termin' }).click()
    await expect(deadlineBanner).toBeHidden()

    // Ścieżka 2: ponowne minięcie terminu → ręczne zakończenie celu
    await setGoalTargetDateInDb(creds.email, 'Kurs TypeScript', yesterday)
    await page.reload()

    await expect(deadlineBanner).toBeVisible()
    await deadlineBanner.getByRole('button', { name: 'Zakończ cel' }).click()
    await expect(deadlineBanner).toBeHidden()
    await expect(page.getByLabel('Wybrany cel')).toContainText('Ukończony')
    await expect(page.getByLabel('Status celu')).toContainText('Cel zakończony')
  })
})
