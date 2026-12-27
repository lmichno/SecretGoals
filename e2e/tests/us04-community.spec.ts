import { randomUUID } from 'node:crypto'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { createTestCredentials, navigateToSection, registerViaUi } from '../helpers/auth'
import { createGoalViaUi } from '../helpers/goals'

async function selectFeedFilter(page: Page, label: string): Promise<void> {
  const tablist = page.locator('[role="tablist"][aria-label="Filtr feedu"]:visible')
  await tablist.getByRole('tab', { name: label }).click()
}

async function openCommentsForCard(page: Page, card: Locator, isMobile: boolean): Promise<Locator> {
  await card.scrollIntoViewIfNeeded()
  await card.getByRole('button', { name: 'Komentarze' }).click()

  if (isMobile) {
    const dialog = page.getByRole('dialog', { name: /Komentarze/ })
    await expect(dialog).toBeVisible()
    return dialog
  }

  const aside = page.locator('aside[aria-label="Komentarze"]')
  await expect(aside).toBeVisible()
  return aside
}

test.describe('US04 – Społeczność: feed, wsparcie i komentarze', () => {
  test('sc. 1: przeglądanie cudzego wpisu pod aliasem, dodanie komentarza, trwałość po odświeżeniu i usunięcie', async ({
    page,
    browser,
    baseURL,
    isMobile,
  }) => {
    const token = randomUUID().slice(0, 8)
    const goalTitle = `Bez kawy ${token}`
    const authorCreds = createTestCredentials('us04-author')
    const viewerCreds = createTestCredentials('us04-viewer')

    // Pierwszy użytkownik tworzy publiczny cel (automatyczny wpis w Społeczności)
    const authorContext = await browser.newContext({ baseURL })
    const authorPage = await authorContext.newPage()
    let authorAlias = ''
    try {
      authorAlias = await registerViaUi(authorPage, authorCreds)
      await createGoalViaUi(authorPage, {
        title: goalTitle,
        category: 'Zdrowie',
        type: 'Seria dzienna',
        visibility: 'Publiczny',
      })
    } finally {
      await authorContext.close()
    }

    // Drugi użytkownik wchodzi do Społeczności, widzi alias (bez e-maila) i komentuje
    const viewerAlias = await registerViaUi(page, viewerCreds)
    await navigateToSection(page, 'Społeczność')

    const card = page.locator('article', { hasText: goalTitle })
    await expect(card).toBeVisible()
    await expect(card).toContainText(authorAlias)
    await expect(page.locator('body')).not.toContainText(authorCreds.email)

    const commentsArea = await openCommentsForCard(page, card, Boolean(isMobile))
    await expect(commentsArea).toContainText('Nikt jeszcze nie skomentował')

    const commentText = `Trzymam kciuki za ten cel ${token}`
    await commentsArea.getByPlaceholder('Napisz coś wspierającego').fill(commentText)
    await commentsArea.getByRole('button', { name: 'Wyślij komentarz' }).click()

    await expect(commentsArea).toContainText(commentText)
    await expect(commentsArea).toContainText(`${viewerAlias} (Ty)`)
    await expect(commentsArea.getByRole('heading', { name: 'Komentarze · 1' })).toBeVisible()

    if (isMobile) {
      await commentsArea.getByRole('button', { name: 'Zamknij' }).click()
      await expect(commentsArea).toBeHidden()
    }
    await expect(card.getByLabel('Liczba komentarzy: 1')).toBeVisible()

    // Po odświeżeniu komentarz nadal jest widoczny
    await page.reload()
    const reloadedCard = page.locator('article', { hasText: goalTitle })
    await expect(reloadedCard).toBeVisible()
    const reloadedComments = await openCommentsForCard(page, reloadedCard, Boolean(isMobile))
    await expect(reloadedComments).toContainText(commentText)

    // Usunięcie własnego komentarza (z potwierdzeniem) zmniejsza licznik do 0
    await reloadedComments
      .getByRole('button', { name: `Usuń komentarz użytkownika ${viewerAlias}` })
      .click()
    await reloadedComments.getByRole('button', { name: 'Usuń', exact: true }).click()

    await expect(reloadedComments).not.toContainText(commentText)
    await expect(reloadedComments).toContainText('Nikt jeszcze nie skomentował')
    await expect(reloadedComments.getByRole('heading', { name: 'Komentarze · 0' })).toBeVisible()

    if (isMobile) {
      await reloadedComments.getByRole('button', { name: 'Zamknij' }).click()
      await expect(reloadedComments).toBeHidden()
    }
    await expect(reloadedCard.getByLabel('Liczba komentarzy: 0')).toBeVisible()
  })

  test('sc. 2: walidacja pustego komentarza, samych spacji i limitu 500 znaków', async ({
    page,
    isMobile,
  }) => {
    const token = randomUUID().slice(0, 8)
    const goalTitle = `Walidacja komentarza ${token}`
    const creds = createTestCredentials('us04-valid')

    await registerViaUi(page, creds)
    await createGoalViaUi(page, {
      title: goalTitle,
      category: 'Kariera',
      type: 'Seria dzienna',
      visibility: 'Publiczny',
    })

    await navigateToSection(page, 'Społeczność')
    const card = page.locator('article', { hasText: goalTitle })
    await expect(card).toBeVisible()

    const commentsArea = await openCommentsForCard(page, card, Boolean(isMobile))
    const input = commentsArea.getByPlaceholder('Napisz coś wspierającego')
    const submitBtn = commentsArea.getByRole('button', { name: 'Wyślij komentarz' })

    // Pusty komentarz
    await submitBtn.click()
    await expect(commentsArea.getByText('Wpisz treść komentarza')).toBeVisible()
    await expect(commentsArea.getByRole('heading', { name: 'Komentarze · 0' })).toBeVisible()

    // Same spacje
    await input.fill('     ')
    await submitBtn.click()
    await expect(commentsArea.getByText('Wpisz treść komentarza')).toBeVisible()
    await expect(commentsArea.getByRole('heading', { name: 'Komentarze · 0' })).toBeVisible()

    // Ponad 500 znaków
    await input.fill('a'.repeat(501))
    await expect(commentsArea.getByText('501/500')).toBeVisible()
    await submitBtn.click()
    await expect(commentsArea.getByText('Komentarz może mieć najwyżej 500 znaków')).toBeVisible()
    await expect(commentsArea.getByRole('heading', { name: 'Komentarze · 0' })).toBeVisible()

    // Poprawny komentarz po poprawce zostaje opublikowany
    await input.fill('Komentarz po poprawce')
    await submitBtn.click()
    await expect(commentsArea).toContainText('Komentarz po poprawce')
    await expect(commentsArea.getByRole('heading', { name: 'Komentarze · 1' })).toBeVisible()
  })

  test('Wspieram: dodanie i cofnięcie wsparcia na cudzym wpisie oraz blokada na własnym', async ({
    page,
    browser,
    baseURL,
  }) => {
    const token = randomUUID().slice(0, 8)
    const goalTitle = `Wsparcie celu ${token}`
    const authorCreds = createTestCredentials('us04-sup-author')
    const supporterCreds = createTestCredentials('us04-sup-viewer')

    // Autor tworzy publiczny cel i sprawdza, że własnego wpisu nie może wesprzeć
    const authorContext = await browser.newContext({ baseURL })
    const authorPage = await authorContext.newPage()
    try {
      await registerViaUi(authorPage, authorCreds)
      await createGoalViaUi(authorPage, {
        title: goalTitle,
        category: 'Sport',
        type: 'Seria dzienna',
        visibility: 'Publiczny',
      })

      await navigateToSection(authorPage, 'Społeczność')
      const ownCard = authorPage.locator('article', { hasText: goalTitle })
      await expect(ownCard).toBeVisible()
      await expect(
        ownCard.getByRole('button', { name: 'Własny wpis — nie możesz go wspierać' })
      ).toBeDisabled()
    } finally {
      await authorContext.close()
    }

    // Inny użytkownik wspiera wpis i potem cofa wsparcie
    await registerViaUi(page, supporterCreds)
    await navigateToSection(page, 'Społeczność')

    const card = page.locator('article', { hasText: goalTitle })
    await expect(card).toBeVisible()
    await card.scrollIntoViewIfNeeded()

    const supportBtn = card.getByRole('button', { name: 'Wspieram' })
    await expect(supportBtn).toBeEnabled()
    await supportBtn.click()

    await expect(card.getByRole('button', { name: 'Cofnij wsparcie' })).toHaveAttribute(
      'aria-pressed',
      'true'
    )
    await expect(card.getByLabel('Liczba wsparć: 1')).toBeVisible()

    // Stan wsparcia utrzymuje się po odświeżeniu
    await page.reload()
    const reloadedCard = page.locator('article', { hasText: goalTitle })
    await expect(reloadedCard).toBeVisible()
    await reloadedCard.scrollIntoViewIfNeeded()
    const undoBtn = reloadedCard.getByRole('button', { name: 'Cofnij wsparcie' })
    await expect(undoBtn).toHaveAttribute('aria-pressed', 'true')
    await expect(reloadedCard.getByLabel('Liczba wsparć: 1')).toBeVisible()

    // Cofnięcie wsparcia
    await undoBtn.click()
    await expect(reloadedCard.getByRole('button', { name: 'Wspieram' })).toHaveAttribute(
      'aria-pressed',
      'false'
    )
    await expect(reloadedCard.getByLabel('Liczba wsparć: 0')).toBeVisible()
  })

  test('filtry feedu: pusty stan „Podobne cele” i powrót do wszystkich wpisów', async ({
    page,
  }) => {
    const creds = createTestCredentials('us04-filters')
    await registerViaUi(page, creds)
    await navigateToSection(page, 'Społeczność')

    // Nowy użytkownik bez celów zawsze ma pusty filtr „Podobne cele” (niezależnie od innych testów)
    await selectFeedFilter(page, 'Podobne cele')
    await expect(page.getByRole('heading', { name: 'Nic tu jeszcze nie ma' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Pokaż wszystkie wpisy' })).toBeVisible()

    // Powrót przyciskiem „Pokaż wszystkie wpisy” przełącza na „Dla Ciebie”
    await page.getByRole('button', { name: 'Pokaż wszystkie wpisy' }).click()
    const tablist = page.locator('[role="tablist"][aria-label="Filtr feedu"]:visible')
    await expect(tablist.getByRole('tab', { name: 'Dla Ciebie' })).toHaveAttribute(
      'aria-selected',
      'true'
    )
  })

  test('poradniki oficjalnego konta: rolka, zdjęcie i rozwijany opis', async ({ page }) => {
    const creds = createTestCredentials('us04-guides')
    await registerViaUi(page, creds)
    await navigateToSection(page, 'Społeczność')
    const guidesLoaded = page.waitForResponse((res) => res.url().includes('filter=guides'))
    await selectFeedFilter(page, 'Poradniki')
    await guidesLoaded

    const reel = page.locator('article', { hasText: 'Głód nikotynowy: przeczekaj 10 minut' })
    // Lista „Dla Ciebie” znika dopiero po animacji zmiany filtra
    await expect(async () => {
      await reel.scrollIntoViewIfNeeded({ timeout: 1000 })
    }).toPass()
    await expect(reel.getByText('Secret Goals', { exact: true })).toBeVisible()
    await expect(reel.getByText('Oficjalne konto', { exact: true })).toBeAttached()
    await expect(reel.getByText(/wideo AI/)).toBeVisible()

    // Testy działają z ograniczonym ruchem, więc rolka czeka na dotknięcie
    await reel.getByRole('button', { name: 'Odtwórz rolkę' }).click()
    await expect(reel.getByRole('button', { name: 'Wstrzymaj rolkę' })).toBeVisible()
    await reel.getByRole('button', { name: 'Wstrzymaj rolkę' }).click()
    await expect(reel.getByRole('button', { name: 'Odtwórz rolkę' })).toBeVisible()

    await reel.getByRole('button', { name: 'Czytaj dalej' }).click()
    await expect(reel.getByRole('button', { name: 'Zwiń' })).toHaveAttribute(
      'aria-expanded',
      'true'
    )

    const photo = page.getByRole('img', { name: /Kuchnia rano/ })
    await photo.scrollIntoViewIfNeeded()
    await expect
      .poll(() => photo.evaluate((img: HTMLImageElement) => img.naturalWidth))
      .toBeGreaterThan(0)
  })

  test('rolka mieści się w karcie na szerokość w każdym rozmiarze okna', async ({ page }) => {
    const creds = createTestCredentials('us04-reel-size')
    await registerViaUi(page, creds)
    await navigateToSection(page, 'Społeczność')
    const guidesLoaded = page.waitForResponse((res) => res.url().includes('filter=guides'))
    await selectFeedFilter(page, 'Poradniki')
    await guidesLoaded

    const reel = page.locator('article', { hasText: 'Głód nikotynowy: przeczekaj 10 minut' })
    const isMobile = (page.viewportSize()?.width ?? 0) < 1024
    const sizes = isMobile
      ? [
          { width: 360, height: 840 },
          { width: 375, height: 667 },
        ]
      : [
          { width: 1440, height: 1307 },
          { width: 1024, height: 768 },
          { width: 1920, height: 700 },
        ]
    for (const size of sizes) {
      await page.setViewportSize(size)
      await expect
        .poll(() =>
          reel.locator('video').evaluate((video) => {
            const box = video.getBoundingClientRect()
            const card = video.parentElement?.parentElement?.getBoundingClientRect()
            return {
              ratio: Math.round((box.width / box.height) * 100) / 100,
              sidesCut: Math.round(box.width - (card?.width ?? 0)),
            }
          })
        )
        .toEqual({ ratio: 0.56, sidesCut: 0 })
    }
  })
})
