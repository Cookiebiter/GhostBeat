import { test, expect } from '@playwright/test'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import { btn, instrument, playNormal } from './helpers'

test('standalone local copy makes no network requests and can save a card', async ({ page }) => {
  const network: string[] = []
  const errors: string[] = []
  page.on('request', req => { if (/^https?:/.test(req.url())) network.push(req.url()) })
  page.on('pageerror', e => errors.push(e.message))
  await instrument(page)
  await page.goto(pathToFileURL(resolve('dist/GhostBeat.html')).href)
  await expect(btn(page, 'Play')).toBeVisible()
  await expect(page.locator('.hero .ghost')).toHaveJSProperty('complete', true)
  expect(await page.evaluate(async () => {
    await document.fonts.ready
    return document.fonts.check('16px "Space Grotesk Variable"')
  })).toBeTruthy()
  await playNormal(page, [0, 0, 0, 0, 0, 0, 0, null])
  await expect(page.locator('.score-stats')).toContainText('87,500')
  const next = page.waitForEvent('download')
  await btn(page, 'Save PNG').click()
  expect((await next).suggestedFilename()).toMatch(/GhostBeat-Standard.*\.png/)
  expect(network).toEqual([])
  expect(errors).toEqual([])
})
