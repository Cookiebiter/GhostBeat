import type { Page } from '@playwright/test'

declare global {
  interface Window {
    capture: {
      clock?: AudioContext
      clicks: number[]
      stops: number
      lengths: number[]
      transitions: [string, number][]
    }
  }
}

/** Observe the real browser Web Audio graph without replacing its clock, data or audio nodes. */
export async function listen(page: Page) {
  await page.addInitScript(() => {
    const seen: Window['capture'] = { clicks: [], stops: 0, lengths: [], transitions: [] }
    window.capture = seen
    const prototype = AudioBufferSourceNode.prototype
    const original = prototype.start
    const originalStop = prototype.stop
    prototype.start = function (...args) {
      if (this.buffer && this.buffer.duration > 0.1) {
        seen.clock = this.context as AudioContext
        seen.clicks.push(args[0] ?? 0)
        seen.lengths.push(this.buffer.duration)
      }
      return original.apply(this, args)
    }
    prototype.stop = function (...args) {
      seen.stops++
      return originalStop.apply(this, args)
    }
    new MutationObserver(() => {
      const phase = document.querySelector('.playfield')?.getAttribute('data-phase')
      if (phase && phase !== seen.transitions.at(-1)?.[0]) seen.transitions.push([phase, performance.now()])
    }).observe(document, { subtree: true, attributes: true, attributeFilter: ['data-phase'], childList: true })
  })
}

/** Dispatch actual game input events against the native output clock. No
 * history injection, score assignment or chart data is supplied by the test. */
export async function tapAlong(page: Page, offsets: number[]) {
  await page.waitForFunction(() => window.capture.clicks.length >= 9)
  return page.evaluate(async delays => {
    const { clock, clicks } = window.capture
    if (!clock) throw new Error('Audio did not start')
    const heard = () => {
      const pair = clock.getOutputTimestamp?.()
      if (pair?.contextTime && pair.performanceTime) {
        return pair.contextTime * 1000 + performance.now() - pair.performanceTime
      }
      return (clock.currentTime - (clock.baseLatency || 0) - (clock.outputLatency || 0)) * 1000
    }
    const times: number[] = []
    const interval = (clicks[1] - clicks[0]) * 1000
    for (const [i, delay] of delays.entries()) {
      const target = clicks[0] * 1000 + interval * (8 + i)
      while (heard() < target + delay) {
        await new Promise(resolve => setTimeout(resolve, Math.max(0, target + delay - heard() - 5)))
      }
      times.push(heard() - target)
      const pad = document.querySelector('.tap-zone')
      if (!pad) throw new Error('Game was interrupted')
      pad.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyZ', key: 'z', bubbles: true, cancelable: true }))
      pad.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyZ', key: 'z', bubbles: true }))
    }
    return times
  }, offsets)
}
