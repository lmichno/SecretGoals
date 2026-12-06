import type { Locator, Page } from '@playwright/test'

export const CELEBRATION_CANVAS_TEST_ID = 'sg-celebration-canvas'

export function celebrationCanvas(page: Page): Locator {
  return page.getByTestId(CELEBRATION_CANVAS_TEST_ID)
}
