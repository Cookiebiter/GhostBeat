import { test, expect } from '@playwright/test'
import { btn, phase, setBpm, level } from './helpers'

test('without Web Audio the game says so and runs a full visual-only round', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window, 'AudioContext', { value: undefined }))
  await page.goto('./')
  await expect(btn(page, 'Audio unavailable')).toBeDisabled()
  await expect(page.locator('.instructions')).toContainText('Visual only')
  await btn(page, 'Settings').click()
  await expect(page.getByText(/doesn’t provide Web Audio/)).toBeVisible()
  await btn(page, 'Close').click()
  await setBpm(page, 240)
  await level(page, 'Easy')
  await btn(page, 'Play').click()
  await phase(page, 'guide')
  await phase(page, 'quiet')
  await expect(page.locator('.ghost, .count, .orb, .guide-dots i')).toHaveCount(0)
  await expect(page.locator('.results')).toBeVisible()
  await expect(page.locator('.miss-mark')).toHaveCount(4)
})
