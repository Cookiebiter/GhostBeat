import { test, expect, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { begin, btn, checkOverflow, finish, instrument, advance, phase } from './helpers'

async function check(page: Page) {
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(260)
  const report = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  expect.soft(report.violations.map(({ id, nodes }) =>
    [id, nodes.map(n => [n.target, n.failureSummary])])).toEqual([])
}
test('home, settings, help, game and results accessibility checks', async ({ page }) => {
  await instrument(page)
  await page.goto('./')
  await check(page)
  await btn(page, 'Settings').click()
  for (const tab of ['Audio', 'Timing', 'Controls', 'Display', 'Data']) {
    await btn(page, tab).click()
    await check(page)
  }
  await btn(page, 'Close').click()
  await btn(page, 'How to play').click()
  await check(page)
  await btn(page, 'Close').click()
  const start = await begin(page)
  await advance(page, start + 4250)
  await phase(page, 'quiet')
  await check(page)
  await finish(page, start + 8600)
  await check(page)
})
test('portrait and landscape player layouts keep controls accessible', async ({ page }) => {
  await instrument(page)
  await page.goto('./')
  for (const [width, height] of [[320, 568], [360, 640], [390, 844], [768, 1024], [1366, 768], [844, 390], [568, 320]]) {
    await page.setViewportSize({ width, height })
    await checkOverflow(page)
    await expect(btn(page, 'Play')).toBeInViewport({ ratio: 1 })
    const start = await begin(page)
    await advance(page, start + 500)
    await phase(page, 'guide')
    await expect(btn(page, 'Exit round')).toBeInViewport()
    await expect(btn(page, /Tap along/)).toBeInViewport()
    await btn(page, 'Exit round').click()
    await btn(page, 'Quit').click()
  }
})
