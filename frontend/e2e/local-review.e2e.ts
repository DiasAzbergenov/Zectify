import { expect, test } from '@playwright/test'

for (const size of ['desktop', '@mobile']) {
  test('same-device review keeps the original commitment and stays offline ' + size, async ({ page }) => {
    if (size === '@mobile') await page.setViewportSize({ width: 390, height: 844 })
    const button = (name: string) => page.getByRole('button', { name, exact: true })
    await page.goto('/')
    await button('Run demo audit').click()
    await expect(page.getByRole('heading', { name: 'Audit results' })).toBeVisible()
    await button('Create commitment').click()
    await expect(page.locator('.proof-page')).toBeVisible()
    await button('Create commitment').click()
    const hash = page.locator('.pf-hash code')
    await expect(hash).toHaveText(/^[a-f0-9]{64}$/)
    const original = await hash.innerText()

    let requests = 0
    page.on('request', request => {
      if (['xhr', 'fetch'].includes(request.resourceType())) requests++
    })
    await button('Review on this device').click()
    await expect(page.getByText('Same-device review · Offline')).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Verify a bundle' })).toBeFocused()
    await expect(hash).toHaveCount(0)
    await expect(page.locator('.pf-file')).toHaveCount(3)
    await button('Verify files').click()
    await expect(hash).toHaveText(original)
    await button('Change one byte').click()
    for (const label of ['Original matched', 'Source rejected', 'Report rejected']) {
      await expect(page.getByText(label)).toBeVisible()
    }
    await expect(page.locator('.proof-page')).toHaveAttribute('data-status', 'local')
    await expect(button('Verify with zecd')).toHaveCount(0)
    expect(await page.locator('.main').evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1)
    await button('Choose other files').click()
    await expect(button('Verify files')).toBeDisabled()
    await expect(hash).toHaveCount(0)
    await expect(page.getByText('Source rejected')).toHaveCount(0)
    await button('Create').click()
    await expect(hash).toHaveText(original)
    expect(requests).toBe(0)
  })
}
