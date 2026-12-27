import { expect, type Locator, type Page } from '@playwright/test'

export type GoalCategoryLabel = 'Nałóg' | 'Finanse' | 'Sport' | 'Kariera' | 'Zdrowie' | 'Inne'
export type GoalTypeLabel = 'Seria dzienna' | 'Cel kwotowy' | 'Licznik tygodniowy'
export type GoalVisibilityLabel = 'Publiczny' | 'Prywatny'

export interface CreateGoalOptions {
  title: string
  description?: string
  category?: GoalCategoryLabel
  type?: GoalTypeLabel
  targetValue?: string
  targetDate?: string
  visibility?: GoalVisibilityLabel
}

/** Pełnoekranowy kreator celu. */
export function goalWizard(page: Page): Locator {
  return page.getByRole('dialog', { name: 'Nowy cel' })
}

/** Klika „Dalej” (na kroku z pustym opisem: „Pomiń”) i czeka na wskazany krok. */
export async function goToNextStep(page: Page, stepNumber: number): Promise<void> {
  const wizard = goalWizard(page)
  await wizard.getByRole('button', { name: /^(Dalej|Pomiń)$/ }).click()
  await expect(wizard.getByText(`Krok ${stepNumber} z 6`)).toBeVisible()
}

/**
 * Otwiera kreator celu niezależnie od pustego stanu oraz rozdzielczości (mobile vs desktop).
 */
export async function openGoalWizard(page: Page): Promise<void> {
  const firstGoalBtn = page.getByRole('button', { name: 'Dodaj pierwszy cel' })
  const desktopBtn = page.getByRole('button', { name: 'Nowy cel', exact: true })
  const mobileBtn = page
    .getByRole('navigation', { name: 'Twoje cele' })
    .getByRole('button', { name: 'Dodaj nowy cel' })

  const trigger = firstGoalBtn.or(desktopBtn).or(mobileBtn).filter({ visible: true })
  await expect(trigger).toBeVisible()
  await trigger.click()

  await expect(goalWizard(page)).toBeVisible()
}

/**
 * Przechodzi otwarty kreator od kategorii do podsumowania, bez zapisu.
 * Bez podanego typu zostaje ten, który podpowiada aplikacja.
 */
export async function fillGoalWizard(page: Page, options: CreateGoalOptions): Promise<void> {
  const wizard = goalWizard(page)

  await wizard.getByRole('radio', { name: options.category ?? 'Inne' }).check({ force: true })
  await goToNextStep(page, 2)

  await wizard.locator('#sg-gname').fill(options.title)
  await goToNextStep(page, 3)

  if (options.type) {
    await wizard.getByRole('radio', { name: options.type }).check({ force: true })
  }
  if (options.targetValue !== undefined) {
    if (options.type === 'Licznik tygodniowy') {
      await wizard
        .getByRole('radio', { name: options.targetValue, exact: true })
        .check({ force: true })
    } else {
      await wizard.locator('#sg-gtarget').fill(options.targetValue)
    }
  }
  await goToNextStep(page, 4)

  if (options.targetDate !== undefined) {
    await wizard.locator('#sg-gdate').fill(options.targetDate)
  }
  await goToNextStep(page, 5)

  if (options.description !== undefined) {
    await wizard.locator('#sg-gdesc').fill(options.description)
  }
  await goToNextStep(page, 6)

  if (options.visibility) {
    await wizard.getByRole('radio', { name: options.visibility }).check({ force: true })
  }
}

/** Przechodzi cały kreator i zapisuje cel. */
export async function fillAndSubmitGoalWizard(
  page: Page,
  options: CreateGoalOptions
): Promise<void> {
  await fillGoalWizard(page, options)
  await goalWizard(page).getByRole('button', { name: 'Utwórz cel' }).click()
}

/**
 * Otwiera kreator, tworzy cel i czeka na zamknięcie kreatora oraz wyświetlenie karty celu.
 */
export async function createGoalViaUi(page: Page, options: CreateGoalOptions): Promise<void> {
  await openGoalWizard(page)
  await fillAndSubmitGoalWizard(page, options)
  await expect(goalWizard(page)).toBeHidden()
  await expect(
    page.getByLabel('Wybrany cel').getByRole('heading', { name: options.title })
  ).toBeVisible()
}

/**
 * Wybiera cel w przełączniku celów (GoalSwitcher).
 */
export async function selectGoalInSwitcher(page: Page, title: string): Promise<void> {
  const switcher = page.getByRole('navigation', { name: 'Twoje cele' })
  await switcher.locator(`button[title="${title}"]`).click()
  await expect(page.getByLabel('Wybrany cel').getByRole('heading', { name: title })).toBeVisible()
}
