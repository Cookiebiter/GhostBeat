import { defineConfig } from '@playwright/test'

export const localURL = 'http://127.0.0.1:4173/GhostBeat/'
export const baseURL = process.env.GHOSTBEAT_URL ?? localURL
export const webServer = process.env.GHOSTBEAT_URL ? undefined : {
  command: 'node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port 4173 --strictPort --base /GhostBeat/',
  url: localURL,
  timeout: 30000,
  reuseExistingServer: !process.env.CI,
}
export default defineConfig({
  testDir: 'e2e',
  testMatch: '**/*.spec.ts',
  timeout: 35000,
  expect: { timeout: 6000 },
  reporter: 'list',
  workers: process.env.CI ? 1 : 2,
  retries: 0,
  use: {
    baseURL, viewport: { width: 1280, height: 800 },
    trace: 'retain-on-failure', screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'chromium', use: { browserName: 'chromium' } },
    { name: 'firefox', use: { browserName: 'firefox' } },
    { name: 'webkit', use: { browserName: 'webkit' } },
  ],
  webServer,
})
