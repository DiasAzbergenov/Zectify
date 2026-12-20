import { expect, test, type Page } from '@playwright/test'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const SAMPLE = path.join(here, 'fixtures', 'sample-tz.md')

async function runAudit(page: Page) {
  await page.goto('/')
  await expect(page.locator('.logo')).toContainText('Zectify')
  await page.getByLabel('Choose specification files').setInputFiles(SAMPLE)
  await expect(page.locator('.file-row')).toContainText('uploaded')
  await page.getByRole('button', { name: 'Start audit' }).click()
  await expect(page.getByRole('heading', { name: 'Audit results' })).toBeVisible()
}

test.describe('frontend-enhance: navigation and accessibility', () => {
  test('views are deep-linked and the browser Back button moves between them', async ({ page }) => {
    await runAudit(page)
    await expect(page).toHaveURL(/#\/overview$/)
    await expect(page).toHaveTitle('Overview · Zectify')
    await page.getByRole('button', { name: /Conflicts/ }).click()
    await expect(page).toHaveURL(/#\/contradictions$/)
    await expect(page).toHaveTitle('Conflicts · Zectify')
    await page.getByText('Conflicting lower and upper limits').click()
    await expect(page).toHaveURL(/#\/contradictions\/finding-/)
    await page.goBack()
    await expect(page).toHaveURL(/#\/contradictions$/)
    await page.goBack()
    await expect(page.getByRole('heading', { name: 'Audit results' })).toBeVisible()
    await page.goForward()
    await expect(page.getByRole('heading', { name: /Conflicts/ })).toBeVisible()
  })

  test('sidebar navigation moves focus to the new heading', async ({ page }) => {
    await runAudit(page)
    await page.getByRole('button', { name: /Requirements/ }).click()
    await expect(page.getByRole('heading', { level: 1, name: /Requirements/ })).toBeFocused()
  })

  test('skip link is first in tab order and jumps to the content', async ({ page }) => {
    await page.goto('/')
    await page.keyboard.press('Tab')
    const skip = page.getByRole('link', { name: 'Skip to content' })
    await expect(skip).toBeFocused()
    await expect(skip).toBeInViewport()
    await page.keyboard.press('Enter')
    await expect(page.locator('#main')).toBeFocused()
  })

  test('source dialog traps focus and returns it to the citation', async ({ page }) => {
    await runAudit(page)
    await page.getByRole('button', { name: /Conflicts/ }).click()
    await page.getByText('Conflicting lower and upper limits').click()
    const detail = page.getByTestId('finding-detail')
    await detail.getByRole('tab', { name: 'Source' }).click()
    const citation = detail.getByRole('tabpanel').locator('button.evidence').first()
    await citation.click()
    const dialog = page.getByRole('dialog', { name: 'Source document' })
    await expect(dialog.getByRole('button', { name: 'Close source' })).toBeFocused()
    await page.keyboard.press('Tab')
    await page.keyboard.press('Tab')
    await expect(dialog.getByRole('button', { name: 'Close source' })).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
    await expect(citation).toBeFocused()
  })

  test('disabled start explains why', async ({ page }) => {
    await page.goto('/')
    const start = page.getByRole('button', { name: 'Start audit' })
    await expect(start).toBeDisabled()
    await expect(page.locator('#start-help')).toHaveText('Add at least one PDF, Markdown or TXT file.')
    await expect(start).toHaveAttribute('aria-describedby', 'start-help')
  })

  test('error toasts can be dismissed', async ({ page }) => {
    await page.route('**/api/documents**', (route) =>
      route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ detail: 'Service temporarily unavailable.' }) }),
    )
    await page.goto('/')
    await page.getByLabel('Choose specification files').setInputFiles(SAMPLE)
    const toast = page.locator('.toast').filter({ hasText: 'Service temporarily unavailable.' })
    await expect(toast).toBeVisible()
    await toast.getByRole('button', { name: 'Dismiss notification' }).click()
    await expect(toast).toBeHidden()
  })
})

test('@mobile touch targets are at least 44px and nothing overflows horizontally', async ({ page }) => {
  await runAudit(page)
  await page.getByRole('button', { name: /Conflicts/ }).click()
  await page.getByText('Conflicting lower and upper limits').click()
  const report = await page.evaluate(() => {
    const vw = document.documentElement.clientWidth
    const small = [...document.querySelectorAll('main button, main [role=tab], nav button')]
      .map((el) => el.getBoundingClientRect())
      .filter((r) => r.width > 0 && r.height < 43.5).length
    return { overflow: document.documentElement.scrollWidth > vw + 1, small }
  })
  expect(report.overflow).toBe(false)
  expect(report.small).toBe(0)
})
