import { test, expect } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { spawnSync } from 'node:child_process'

for (const size of ['desktop', '@mobile']) {
  test('private handoff to a fresh reviewer and the Python CLI ' + size, async ({ page, browser }) => {
    const mobile = size === '@mobile'
    if (mobile) await page.setViewportSize({ width: 390, height: 844 })
    const button = (name: string) => page.getByRole('button', { name, exact: true })
    await page.goto('/')
    const model = page.locator(mobile ? '.dock .zec-mascot' : '.hero-spec .zec-mascot')
    await expect(model).toBeVisible()
    await expect(model.locator('canvas:visible, .robot:visible')).toHaveCount(1)
    await expect(page.locator('main')).toBeVisible()
    expect(await page.evaluate(() => document.body.scrollWidth <= innerWidth)).toBe(true)
    const picker = page.waitForEvent('filechooser')
    await button('Start an audit').click()
    await (await picker).setFiles(['../benchmarks/fixtures/bank-audit.md', '../benchmarks/fixtures/bank-performance.txt'])
    await expect(page.locator('.file-row[data-state="ready"]')).toHaveCount(2)
    await button('Start audit').click()
    await expect(page.getByText('Partial coverage')).toBeVisible()
    await page.locator('.dock-trigger').press('Enter')
    await page.getByLabel('Your question').fill('Which requirements conflict?')
    await button('Send').click()
    await expect(page.locator('.reply button.evidence')).toHaveCount(2)
    await button('Close Copilot').click()
    await button('Report').click()
    const exportFile = async (label: string) => {
      const saved = page.waitForEvent('download')
      await button(label).click()
      return await saved
    }
    const json = await exportFile('Download JSON')
    const markdown = await exportFile('Download Markdown')
    expect(markdown.suggestedFilename()).toMatch(/^zectify-report-.*[.]md$/)
    expect((await readFile(await markdown.path())).length).toBeGreaterThan(0)
    await button('Document proof').click()
    await button('Create commitment').click()
    await expect(page.getByTestId('spec-status')).toHaveAttribute('data-state', 'proof_created')

    // Playwright puts these synthetic downloads in its disposable browser context.
    const paths: string[] = []
    for (const name of ['bank-audit.md', 'bank-performance.txt', 'audit.json', 'opening.json']) {
      const pending = page.waitForEvent('download')
      await button('Download ' + name).click()
      paths.push(await (await pending).path())
    }
    expect(await readFile(paths[2])).toEqual(await readFile(await json.path()))
    const python = process.env.SPECGUARD_PYTHON ?? (process.platform === 'win32' ? '.venv/Scripts/python.exe' : '.venv/bin/python')
    const verified = spawnSync(python, ['-m', 'specguard.proof', 'check',
      '--input', paths[0], '--input', paths[1], '--report', paths[2], '--opening', paths[3]],
    { cwd: resolve('..'), timeout: 12000, windowsHide: true })
    expect(verified.error).toBeUndefined()
    expect(verified.status).toBe(0)
    const reviewer = await browser.newPage({ viewport: page.viewportSize()! })
    try {
      const requests: string[] = []
      reviewer.on('request', req => {
        // Vite loads /src/api/client.ts. Only the root /api/ prefix is proxied.
        if (req.method() !== 'GET' || new URL(req.url()).pathname.startsWith('/api/')) requests.push(req.resourceType())
      })
      await reviewer.goto(new URL('/#/proof', page.url()).href)
      await reviewer.waitForLoadState('networkidle')
      await reviewer.context().setOffline(true)
      const attach = async (i: number, name: string) => ({ name, mimeType: 'application/octet-stream', buffer: await readFile(paths[i]) })
      const first = await attach(0, 'bank-audit.md')
      const second = await attach(1, 'bank-performance.txt')
      const report = await attach(2, 'audit.json')
      await reviewer.getByLabel('Source files').setInputFiles([second, first])
      await reviewer.getByLabel('JSON report').setInputFiles(report)
      await reviewer.getByLabel('Opening or receipt').setInputFiles(await attach(3, 'opening.json'))
      const check = reviewer.getByRole('button', { name: 'Verify files' })
      await check.click()
      await expect(reviewer.getByTestId('spec-status')).toHaveAttribute('data-state', 'proof_rejected')
      await reviewer.getByRole('button', { name: 'Move source 2 up' }).click()
      await check.click()
      await expect(reviewer.getByTestId('spec-status')).toHaveAttribute('data-state', 'proof_local')
      await expect(reviewer.locator('.pf-checks li')).toHaveCount(5)
      await expect(reviewer.getByRole('heading', { name: 'Verified locally' })).toBeVisible()
      expect(await reviewer.evaluate(() => document.body.scrollWidth <= innerWidth)).toBe(true)
      report.buffer[report.buffer.indexOf(32)] = 9
      await reviewer.getByLabel('JSON report').setInputFiles(report)
      await check.click()
      await expect(reviewer.getByText(/Report or receipt data has changed/)).toBeVisible()
      first.buffer[0] ^= 1
      await reviewer.getByLabel('Source files').setInputFiles([first, second])
      await reviewer.getByLabel('JSON report').setInputFiles(await attach(2, 'audit.json'))
      await check.click()
      await expect(reviewer.getByText(/Source file #1 has changed/)).toBeVisible()
      await reviewer.locator('.dock .robot image').evaluate(async el => {
        const frame = new Image()
        frame.src = el.getAttribute('href')!
        await frame.decode()
        if (frame.naturalWidth !== 512) throw Error('Missing offline verification frame')
      })
      expect(requests).toEqual([])
    } finally {
      await reviewer.close()
    }
  })
}
