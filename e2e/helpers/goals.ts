import { expect, type Page } from '@playwright/test'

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

/**
 * Otwiera modal dodawania celu niezależnie od pustego stanu oraz rozdzielczości (mobile vs desktop).
 */
export async function openAddGoalModal(page: Page): Promise<void> {
  const firstGoalBtn = page.getByRole('button', { name: 'Dodaj pierwszy cel' })
  if (await firstGoalBtn.isVisible()) {
    await firstGoalBtn.click()
  } else {
    const desktopBtn = page.getByRole('button', { name: 'Nowy cel', exact: true })
    const mobileBtn = page
      .getByRole('navigation', { name: 'Twoje cele' })
      .getByRole('button', { name: 'Dodaj nowy cel' })
    if (await desktopBtn.isVisible()) {
      await desktopBtn.click()
    } else {
      await mobileBtn.click()
    }
  }

  await expect(page.getByRole('dialog', { name: 'Nowy cel' })).toBeVisible()
}

/**
 * Wypełnia i wysyła formularz tworzenia celu w otwartym modalu.
 */
export async function fillAndSubmitGoalModal(
  page: Page,
  options: CreateGoalOptions
): Promise<void> {
  const dialog = page.getByRole('dialog', { name: 'Nowy cel' })

  await dialog.locator('#sg-gname').fill(options.title)

  if (options.description !== undefined) {
    await dialog.locator('#sg-gdesc').fill(options.description)
  }

  if (options.category) {
    await dialog
      .locator('fieldset', { hasText: 'Kategoria' })
      .locator('label', { hasText: options.category })
      .click()
  }

  if (options.type) {
    await dialog
      .locator('fieldset', { hasText: 'Typ celu' })
      .locator('label', { hasText: options.type })
      .click()
  }

  if (options.targetValue !== undefined) {
    await dialog.locator('#sg-gtarget').fill(options.targetValue)
  }

  if (options.targetDate !== undefined) {
    await dialog.locator('#sg-gdate').fill(options.targetDate)
  }

  if (options.visibility) {
    await dialog
      .locator('fieldset', { hasText: 'Widoczność' })
      .locator('label', { hasText: options.visibility })
      .click()
  }

  await dialog.getByRole('button', { name: 'Utwórz cel' }).click()
}

/**
 * Otwiera modal, tworzy cel i czeka na jego zamknięcie oraz wyświetlenie karty celu.
 */
export async function createGoalViaUi(page: Page, options: CreateGoalOptions): Promise<void> {
  await openAddGoalModal(page)
  await fillAndSubmitGoalModal(page, options)
  await expect(page.getByRole('dialog', { name: 'Nowy cel' })).toBeHidden()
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
