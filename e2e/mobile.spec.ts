import { expect, test } from '@playwright/test'

test('mobile: sample record opens at the top, fits the viewport and navigates with bottom tabs', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: /Know which chapter to open/ })).toBeVisible()
  await page.getByLabel('Explore with sample data').check()
  await page.getByRole('button', { name: /Open sample record/ }).click()
  await expect(page.locator('.app-shell')).toBeVisible()
  await expect(page.locator('.mobile-top')).toBeVisible()
  await expect(page.locator('.mobile-nav')).toBeVisible()

  // Onboarding finishes at the top of the dashboard, with the lead visible.
  const scrollY = await page.evaluate(() => window.scrollY)
  expect(scrollY).toBeLessThan(10)
  await expect(page.locator('.lead-note')).toBeInViewport()

  // Every main page fits the narrow viewport without sideways scrolling.
  for (const [label, heading] of [
    ['Papers', 'Papers'],
    ['Progress', 'Performance'],
    ['Syllabus', 'Syllabus'],
  ] as const) {
    await page.locator('.mobile-nav').getByRole('link', { name: label }).click()
    await expect(page.getByRole('heading', { name: heading, exact: true })).toBeVisible()
    const sizes = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }))
    expect(sizes.scrollWidth).toBeLessThanOrEqual(sizes.clientWidth)
    expect(await page.evaluate(() => window.scrollY)).toBeLessThan(10)
  }

  // The syllabus search and chapter controls work at 390px.
  await page.getByLabel('Search chapters').fill('Thermodynamics')
  await expect(page.locator('.chapter-row').first()).toBeVisible()
  await expect(page.locator('.chapter-row').first().getByRole('radio', { name: 'Completed (coverage)' })).toBeVisible()

  // Revision tab is reachable and fits.
  await page.getByRole('tab', { name: 'Revision' }).click()
  await expect(page.getByRole('heading', { name: 'Overdue' })).toBeVisible()
  const revSizes = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }))
  expect(revSizes.scrollWidth).toBeLessThanOrEqual(revSizes.clientWidth)

  // Settings link in the mobile top bar opens settings.
  await page.locator('.mobile-top').getByRole('link', { name: 'Settings' }).click()
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible()
})
