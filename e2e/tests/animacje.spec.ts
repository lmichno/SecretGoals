import { expect, test } from '@playwright/test'
import { celebrationCanvas } from '../helpers/animations'
import { createTestCredentials, registerViaUi } from '../helpers/auth'
import { createGoalViaUi } from '../helpers/goals'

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
})
