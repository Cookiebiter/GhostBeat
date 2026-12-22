import { expect, type Page } from '@playwright/test'

declare global {
  interface Window {
    audioTest: {
      at: number
      sources: { at: number; stopped: boolean; duration: number; volume: number }[]
      interrupt: () => void
      created: number
    }
  }
}

/** Deterministic Web Audio double in the test page only. Input dispatch,
 * React, the session, scoring, rendering and storage use the production build. */
export async function instrument(page: Page) {
  await page.addInitScript(() => {
    const state: Window['audioTest'] = { at: 0, sources: [], interrupt: () => {}, created: 0 }
    window.audioTest = state
    // Anchor the virtual clock to the actual event rather than time spent
    // waiting for a busy test worker to dispatch it. The native AudioContext
    // suite separately exercises the real browser's two time domains.
    let inputStamp: number | undefined
    const capture = (event: Event) => {
      if (!state.at) return
      inputStamp = event.timeStamp
      setTimeout(() => { inputStamp = undefined }, 0)
    }
    window.addEventListener('keydown', capture, true)
    window.addEventListener('pointerdown', capture, true)
    class Device extends EventTarget {
      sampleRate = 48000
      state = 'running'
      baseLatency = 0
      outputLatency = 0
      destination = {}
      constructor() {
        super()
        state.created++
        state.interrupt = () => {
          this.state = 'suspended'
          this.dispatchEvent(new Event('statechange'))
        }
      }
      get currentTime() { return state.at / 1000 }
      async resume() { this.state = 'running' }
      getOutputTimestamp() { return { contextTime: this.currentTime, performanceTime: inputStamp ?? performance.now() } }
      createBuffer(_channels: number, length: number, rate: number) {
        const data = new Float32Array(length)
        return { duration: length / rate, getChannelData: () => data }
      }
      createGain() { return { gain: { value: 0 }, connect() {}, disconnect() {} } }
      createBufferSource() {
        const item = { at: 0, stopped: false, duration: 0, volume: 0 }
        return {
          buffer: { duration: 0 }, gain: { value: 0 },
          connect(node: { gain: { value: number } }) { this.gain = node.gain; return node },
          disconnect() {},
          start(time: number) {
            item.at = Math.round(time * 1000)
            item.duration = this.buffer.duration
            item.volume = this.gain.value
            state.sources.push(item)
          },
          stop() { item.stopped = true },
        }
      }
    }
    Object.defineProperty(window, 'AudioContext', { configurable: true, value: Device })
  })
}
export const btn = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name, exact: typeof name === 'string' })
export const phase = (page: Page, name: string) =>
  expect(page.locator('.playfield')).toHaveAttribute('data-phase', name)
export const advance = (page: Page, at: number) => page.evaluate(t => { window.audioTest.at = t }, at)
export const liveSources = (page: Page) =>
  page.evaluate(() => window.audioTest.sources.filter(node => !node.stopped && node.duration > 0.1))

export async function choose(page: Page, mode: string) {
  await page.locator('button.mode').click()
  await btn(page, new RegExp('^' + mode)).click()
}
export async function level(page: Page, difficulty: string) {
  await page.locator('button.level').click()
  await btn(page, new RegExp('^' + difficulty)).click()
}
export async function setBpm(page: Page, bpm: number) {
  await page.getByLabel('BPM', { exact: true }).fill(String(bpm))
  await page.getByLabel('BPM', { exact: true }).press('Enter')
}
export async function begin(page: Page, button = 'Play') {
  const at = await page.evaluate(() => window.audioTest.at)
  await btn(page, button).click()
  await phase(page, 'count')
  return at + 3000
}
export async function keyAt(page: Page, t: number, key = 'z') {
  await advance(page, t)
  await page.keyboard.press(key)
}
export async function finish(page: Page, t: number) {
  await advance(page, t)
  await expect(page.locator('.results')).toBeVisible()
}
export async function playNormal(page: Page, errors: (number | null)[], button = 'Play') {
  const start = await begin(page, button)
  for (const [i, delta] of errors.entries()) {
    if (delta !== null) await keyAt(page, start + (8 + i) * 500 + delta)
  }
  await keyAt(page, start + 8000, 'Space')
  await finish(page, start + 8550)
}

export async function checkOverflow(page: Page) {
  expect(await page.evaluate(() => {
    const targets = [document.documentElement, ...document.querySelectorAll('dialog, .console, .config-box, .report, .card, .sections')]
    return targets.filter(el => el.scrollWidth > el.clientWidth + 2).map(x => x.className || x.tagName)
  })).toEqual([])
}
