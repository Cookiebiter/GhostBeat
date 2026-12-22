import { defineConfig } from '@playwright/test'
import { baseURL, webServer } from './playwright.config'

export default defineConfig({
  testDir: 'e2e',
  testMatch: 'screenshots.ts',
  webServer,
  workers: 1,
  outputDir: 'test-results/screenshots',
  timeout: 40000,
  use: {
    browserName: 'chromium', baseURL, viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1, reducedMotion: 'no-preference',
  },
})
