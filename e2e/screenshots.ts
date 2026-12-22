import { test, expect } from '@playwright/test'
import { btn, phase } from './helpers'
import { listen, tapAlong } from './native'

test('capture the actual production UI for the README', async ({ page }) => {
  await listen(page)
  await page.goto('./')
  await expect(btn(page, 'Play')).toBeVisible()
  await page.evaluate(async () => {
    await document.fonts.ready
    await Promise.all([...document.images].map(img => img.decode()))
  })
  await page.screenshot({ path: 'docs/home.png', animations: 'disabled' })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.screenshot({ path: 'docs/phone.png', animations: 'disabled' })
  await page.setViewportSize({ width: 1280, height: 960 })
  await btn(page, 'Play').click()
  await page.mouse.move(5, 5)
  await phase(page, 'guide')
  await page.waitForFunction(() => document.querySelectorAll('.guide-dots .on').length >= 4)
  await page.waitForTimeout(220)
  await page.screenshot({ path: 'docs/guided.png' })
  await tapAlong(page, [-27, -5, -12, 0, 14, 21, 17, 34, 0])
  await expect(page.locator('.results')).toBeVisible()
  await page.waitForTimeout(350)
  await page.screenshot({ path: 'docs/results.png', fullPage: true })
  console.log('Captured actual round', await page.locator('.report').innerText())
})
