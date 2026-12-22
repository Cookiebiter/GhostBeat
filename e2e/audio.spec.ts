import { test, expect } from '@playwright/test'
import { btn, phase } from './helpers'
import { listen, tapAlong } from './native'

test.beforeEach(async ({ page }) => {
  test.skip(!(await page.evaluate(() => typeof AudioContext === 'function')),
    'This engine does not expose Web Audio. The visual fallback is tested in a separate suite.')
})

test.afterEach(async ({ page }, result) => {
  if (result.status !== 'failed' || page.isClosed()) return
  console.log('Native audio diagnostics', await page.evaluate(() => ({
    screen: document.body.innerText, state: window.capture?.clock?.state,
    time: window.capture?.clock?.currentTime, scheduled: window.capture?.clicks,
    phases: window.capture?.transitions,
  })))
})

test('native audio schedules eight evenly spaced clicks and a distinct return during a complete round', async ({ page }) => {
  await listen(page)
  await page.goto('./')
  await btn(page, 'Play').click()
  await phase(page, 'guide')
  const input = await tapAlong(page, [-15, 0, 8, 15, 5, -22, -5, 14, 0])
  await expect(page.locator('.results')).toBeVisible()
  const data = await page.evaluate(() => {
    const { clicks, lengths, transitions } = window.capture
    return { clicks, lengths, transitions }
  })
  expect(data.clicks).toHaveLength(9)
  const first = data.clicks[0]
  for (let i = 0; i < 8; i++) expect(data.clicks[i] - first).toBeCloseTo(i * 0.5, 6)
  expect(data.clicks[8] - first).toBeCloseTo(8, 6)
  expect(data.lengths[8]).toBeGreaterThan(data.lengths[0])
  const phases = data.transitions.map(([p]) => p)
  expect(phases).toEqual(expect.arrayContaining(['count', 'guide', 'vanish', 'quiet', 'return']))
  expect(input).toHaveLength(9)
  expect(await page.locator('.point').count()).toBeGreaterThanOrEqual(6)
  await expect(page.locator('.sample')).toHaveCount(8)
  await expect(page.locator('.reading')).not.toHaveText(/Multiple taps/)
})

test('suspending an actual AudioContext cancels the graph and leaves no score', async ({ page }) => {
  await listen(page)
  await page.goto('./')
  await btn(page, 'Play').click()
  await phase(page, 'count')
  await page.evaluate(async () => { await window.capture.clock?.suspend() })
  await expect(page.locator('.stopped')).toContainText('Audio was interrupted')
  expect(await page.evaluate(() => window.capture.stops)).toBe(9)
  await btn(page, 'Quit').click()
  await expect(page.locator('.personal')).toContainText('—')
})
