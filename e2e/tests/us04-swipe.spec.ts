import { expect, test, type Page } from '@playwright/test'
import { createTestCredentials, navigateToSection, registerViaUi } from '../helpers/auth'

// Domyślny chromium-headless-shell nie dociąga feedu do wpisu po geście dotykowym, pełny Chromium tak
test.use({ channel: 'chromium' })

async function selectFeedFilter(page: Page, label: string): Promise<void> {
  const tablist = page.locator('[role="tablist"][aria-label="Filtr feedu"]:visible')
  await tablist.getByRole('tab', { name: label }).click()
}

test.describe('US04 – Społeczność: gesty dotykowe', () => {
  test('mocny swipe przechodzi tylko do następnego wpisu', async ({ page }) => {
    test.skip((page.viewportSize()?.width ?? 0) >= 1024, 'Gest dotykowy dotyczy telefonu')
    const creds = createTestCredentials('us04-swipe')
    await registerViaUi(page, creds)
    await navigateToSection(page, 'Społeczność')
    const guidesLoaded = page.waitForResponse((res) => res.url().includes('filter=guides'))
    await selectFeedFilter(page, 'Poradniki')
    await guidesLoaded

    const feed = page.locator('.snap-mandatory')
    const position = () => feed.evaluate((el) => el.scrollTop / el.clientHeight)
    await expect(page.locator('article').nth(3)).toBeAttached()
    await expect.poll(position).toBe(0)

    // Znaczniki czasu co 8 ms dają szybki, długi gest niezależnie od obciążenia komputera
    const cdp = await page.context().newCDPSession(page)
    const flickUp = async () => {
      let timestamp = Date.now() / 1000
      const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', y?: number) => {
        timestamp += 0.008
        const touchPoints = y === undefined ? [] : [{ x: 150, y }]
        return cdp.send('Input.dispatchTouchEvent', { type, timestamp, touchPoints })
      }
      await touch('touchStart', 720)
      for (let y = 648; y >= 72; y -= 72) await touch('touchMove', y)
      await touch('touchEnd')
    }

    for (const expected of [1, 2, 3]) {
      await flickUp()
      // Czekamy, aż feed stanie w miejscu, żeby wykryć przeskok o kilka wpisów
      await expect(async () => {
        const before = await position()
        await page.waitForTimeout(400)
        expect(before).toBeGreaterThan(expected - 1)
        expect(await position()).toBe(before)
      }).toPass()
      expect(await position()).toBeCloseTo(expected, 1)
    }
  })
})
