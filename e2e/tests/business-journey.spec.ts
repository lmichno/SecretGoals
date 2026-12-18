import { expect, test } from '@playwright/test'
import {
  ALIAS_PATTERN,
  createTestCredentials,
  loginViaUi,
  navigateToSection,
} from '../helpers/auth'
import { getTodayWarsaw, shiftDay } from '../helpers/db'
import { createGoalViaUi, selectGoalInSwitcher } from '../helpers/goals'

test.describe('Pełny scenariusz biznesowy UAT (US01 → US02 → US03 → Profil)', () => {
  test('nowy użytkownik przechodzi pełny cykl korzystania z aplikacji', async ({ page }) => {
    const creds = createTestCredentials('journey')
    const futureDeadline = shiftDay(getTodayWarsaw(), 60)
    let assignedAlias = ''
    let chosenAlias = ''

    await test.step('1. Wejście jako gość i rejestracja konta z podglądem aliasu (US01)', async () => {
      await page.goto('/cele')

      await expect(page.getByRole('tab', { name: 'Logowanie' })).toHaveAttribute(
        'aria-selected',
        'true'
      )
      await page.getByRole('tab', { name: 'Rejestracja' }).click()

      // Alias wylosowany przez serwer i przycisk „Losuj”, który daje nowy
      const formAlias = page.getByTestId('register-alias')
      await expect(formAlias).toHaveText(ALIAS_PATTERN)
      const firstAlias = (await formAlias.textContent())?.trim() ?? ''
      await page.getByRole('button', { name: 'Losuj' }).click()
      await expect(formAlias).not.toHaveText(firstAlias)
      chosenAlias = (await formAlias.textContent())?.trim() ?? ''

      await page.locator('#auth-email').fill(creds.email)
      await page.locator('#auth-password').fill(creds.password)
      await page.locator('#auth-password-repeat').fill(creds.password)
      await page.getByRole('checkbox').check()
      await page.getByRole('button', { name: 'Załóż konto' }).click()
    })

    await test.step('2. Ekran powitalny, przypisany alias, prywatność i trwałość sesji (US01)', async () => {
      await expect(page.getByRole('heading', { name: 'Witaj w Secret Goals' })).toBeVisible()

      const aliasText = await page.getByTestId('user-alias').textContent()
      assignedAlias = aliasText?.trim() ?? ''

      // Konto dostaje dokładnie ten alias, który był widoczny w formularzu
      expect(assignedAlias).toBe(chosenAlias)
      await expect(page.locator('body')).not.toContainText(creds.email)

      // Sesja w ciasteczku httpOnly utrzymuje się po przeładowaniu strony
      await page.reload()
      await expect(page.getByRole('heading', { name: 'Witaj w Secret Goals' })).toBeVisible()
      await expect(page.locator('body')).toContainText(assignedAlias)
    })

    await test.step('3. Cel 1 (Seria dzienna): utworzenie, postęp z notatką dla kibiców, cofnięcie i ponowny zapis (US02 + US03)', async () => {
      await createGoalViaUi(page, {
        title: 'Zero nikotyny',
        description: 'Pierwsze 30 dni bez papierosa dla zdrowia.',
        category: 'Nałóg',
        type: 'Seria dzienna',
        targetDate: futureDeadline,
        visibility: 'Publiczny',
      })

      const goalCard = page.getByLabel('Wybrany cel')
      const progressCard = page.getByLabel('Aktualizacja postępu')
      const historyCard = page.getByLabel('Historia postępów')

      await expect(goalCard).toContainText('Pierwsze 30 dni bez papierosa dla zdrowia.')
      await expect(goalCard).toContainText('Publiczny')
      await expect(goalCard).toContainText('dni z rzędu')

      // Zapis dnia z notatką udostępnioną kibicom
      await progressCard
        .locator('#sg-progress-note')
        .fill('Poranna kawa bez papierosa — udało się!')
      await progressCard.getByLabel('Pokaż notatkę kibicom').check()
      await progressCard.getByRole('button', { name: 'Zaliczone na dziś' }).click()

      await expect(progressCard.getByRole('button', { name: 'Dzień 1 zaliczony' })).toBeDisabled()
      await expect(goalCard).toContainText('dzień z rzędu')
      await expect(historyCard).toContainText('Dzień zaliczony')
      await expect(historyCard).toContainText('Poranna kawa bez papierosa — udało się!')
      await expect(historyCard).toContainText('Widoczne dla kibiców')

      // Cofnięcie wpisu z toasta
      const toast = page.getByRole('status')
      await expect(toast).toBeVisible()
      await toast.getByRole('button', { name: 'Cofnij' }).click()

      await expect(progressCard.getByRole('button', { name: 'Zaliczone na dziś' })).toBeEnabled()
      await expect(historyCard).toContainText('Brak zapisanych wpisów')

      // Ponowny zapis dnia z prywatną notatką (bez udostępniania kibicom)
      await progressCard.locator('#sg-progress-note').fill('Krótki spacer zamiast przerwy')
      await progressCard.getByRole('button', { name: 'Zaliczone na dziś' }).click()

      await expect(progressCard.getByRole('button', { name: 'Dzień 1 zaliczony' })).toBeDisabled()
      await expect(historyCard).toContainText('Krótki spacer zamiast przerwy')
      await expect(historyCard).not.toContainText('Widoczne dla kibiców')
    })

    await test.step('4. Cel 2 (Cel kwotowy): kamień milowy 50%, Pochwal się społeczności i ukończenie 100% (US02 + US03)', async () => {
      await createGoalViaUi(page, {
        title: 'Poduszka finansowa',
        description: 'Rezerwa na nieprzewidziane wydatki.',
        category: 'Finanse',
        type: 'Cel kwotowy',
        targetValue: '1000',
        visibility: 'Publiczny',
      })

      // Przełączenie między celami w GoalSwitcher
      await selectGoalInSwitcher(page, 'Zero nikotyny')
      await selectGoalInSwitcher(page, 'Poduszka finansowa')

      const progressCard = page.getByLabel('Aktualizacja postępu')
      const goalCard = page.getByLabel('Wybrany cel')

      // Szybka wpłata +500 zł → próg 50% (kamień milowy)
      await progressCard.getByRole('button', { name: '+500 zł' }).click()

      const milestoneDialog = page.getByRole('dialog', { name: '50% celu osiągnięte' })
      await expect(milestoneDialog).toBeVisible()
      await milestoneDialog
        .locator('#sg-milestone-share')
        .fill('Połowa kwoty już odłożona, lecę dalej!')
      await milestoneDialog.getByRole('button', { name: 'Pochwal się społeczności' }).click()
      await expect(milestoneDialog).toContainText('Zapisano tekst w Społeczności.')
      await milestoneDialog.getByRole('button', { name: 'Zamknij', exact: true }).click()
      await expect(milestoneDialog).toBeHidden()

      await expect(goalCard).toContainText('50%')

      // Wpłata przez modal „Inna kwota” → 100% i automatyczne ukończenie celu
      await progressCard.getByRole('button', { name: 'Inna kwota' }).click()
      const amountDialog = page.getByRole('dialog', { name: 'Inna kwota' })
      await expect(amountDialog).toBeVisible()
      await amountDialog.locator('#sg-custom-amount').fill('500')
      await amountDialog.locator('#sg-custom-amount-note').fill('Ostatnia wpłata z premii')
      await amountDialog.getByRole('button', { name: 'Dodaj wpłatę' }).click()
      await expect(amountDialog).toBeHidden()

      const completedDialog = page.getByRole('dialog', { name: 'Cel osiągnięty' })
      await expect(completedDialog).toBeVisible()
      await expect(completedDialog).toContainText('100% · Cel ukończony')
      await expect(completedDialog.getByRole('button', { name: 'Ambitniejszy cel' })).toBeVisible()
      await completedDialog.getByRole('button', { name: 'Pomiń na razie' }).click()
      await expect(completedDialog).toBeHidden()

      await expect(goalCard).toContainText('Ukończony')
      await expect(goalCard).toContainText('100%')
      await expect(page.getByLabel('Status celu')).toContainText('Cel zakończony')
    })

    await test.step('5. Cel 3 (Licznik tygodniowy, prywatny): sesje +1/−, archiwizacja i trwałe usunięcie (US02 + US03)', async () => {
      await createGoalViaUi(page, {
        title: 'Bieganie w parku',
        category: 'Sport',
        type: 'Licznik tygodniowy',
        targetValue: '3',
        visibility: 'Prywatny',
      })

      const goalCard = page.getByLabel('Wybrany cel')
      const progressCard = page.getByLabel('Aktualizacja postępu')

      await expect(goalCard).toContainText('Prywatny')
      await expect(progressCard.getByLabel('Pokaż notatkę kibicom')).toHaveCount(0)

      await progressCard.getByRole('button', { name: '+1' }).click()
      await expect(progressCard).toContainText('1/3')
      await expect(goalCard).toContainText('1/3')

      await progressCard.getByRole('button', { name: 'Odejmij jeden' }).click()
      await expect(progressCard).toContainText('0/3')

      // Archiwizacja celu
      await goalCard.getByRole('button', { name: 'Zarchiwizuj cel' }).click()
      await goalCard.getByRole('button', { name: 'Tak, zarchiwizuj' }).click()
      await expect(page.getByRole('status')).toContainText('Cel został zarchiwizowany.')
      await expect(
        page
          .getByRole('navigation', { name: 'Twoje cele' })
          .locator('button[title="Bieganie w parku"]')
      ).toHaveCount(0)

      // Trwałe usunięcie ukończonego celu kwotowego
      await selectGoalInSwitcher(page, 'Poduszka finansowa')
      await goalCard.getByRole('button', { name: 'Usuń cel' }).click()
      await goalCard.getByRole('button', { name: 'Usuń na stałe' }).click()
      await expect(page.getByRole('status')).toContainText('Cel został trwale usunięty.')
      await expect(
        page
          .getByRole('navigation', { name: 'Twoje cele' })
          .locator('button[title="Poduszka finansowa"]')
      ).toHaveCount(0)
    })

    await test.step('6. Profil, wylogowanie, ochrona /cele i ponowne zalogowanie (US01)', async () => {
      await navigateToSection(page, 'Profil')
      await expect(page.getByRole('heading', { name: 'Profil' })).toBeVisible()
      await expect(page.getByLabel('Tożsamość')).toContainText(assignedAlias)
      await expect(page.locator('body')).not.toContainText(creds.email)

      await page.getByRole('button', { name: 'Wyloguj' }).click()
      await expect(page.getByRole('button', { name: 'Zaloguj się' })).toBeVisible()

      // Próba wejścia na /cele bez sesji pokazuje formularz logowania
      await page.goto('/cele')
      await expect(page.getByRole('button', { name: 'Zaloguj się' })).toBeVisible()

      // Ponowne zalogowanie przywraca zachowane dane
      await loginViaUi(page, creds)
      await expect(
        page.getByLabel('Wybrany cel').getByRole('heading', { name: 'Zero nikotyny' })
      ).toBeVisible()
      await expect(page.getByLabel('Historia postępów')).toContainText(
        'Krótki spacer zamiast przerwy'
      )
    })
  })
})
