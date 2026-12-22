import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { eventTimeMs, synthesize, toAudioMs, type Sound, type SoundClock } from '../src/game/audio'
import { type Settings, defaults, voices } from '../src/game/profile'
import { defaultConfig, summarize, timeline } from '../src/game/rules'
import { Session, acceptsKey, acceptsPointer, viewAt, type Destination } from '../src/game/session'

class Clock implements SoundClock {
  sounds: { at: number, kind: Sound }[] = []
  interrupt = () => {}
  resume = vi.fn(async () => {})
  now = (eventTime?: number) => eventTime ?? Date.now()
  silence = vi.fn(() => { this.sounds = [] })
  onInterruption = (handler: () => void) => {
    this.interrupt = handler
    return () => { this.interrupt = () => {} }
  }
  schedule = (at: number, kind: Sound) => { this.sounds.push({ at, kind }) }
}

let win: EventTarget, doc: EventTarget & { hidden: boolean }
beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(0)
  win = new EventTarget()
  doc = Object.assign(new EventTarget(), { hidden: false })
  vi.stubGlobal('window', win)
  vi.stubGlobal('document', doc)
  vi.stubGlobal('requestAnimationFrame', vi.fn().mockReturnValue(1))
  vi.stubGlobal('cancelAnimationFrame', vi.fn())
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

function prepare(target: Destination = defaultConfig, changes: Partial<Settings> = {}, clock = new Clock()) {
  const events = { frame: vi.fn(), complete: vi.fn(), interrupted: vi.fn(), estimate: vi.fn() }
  const game = new Session(clock, target, { ...defaults(), ...changes }, events)
  return { game, clock, events }
}

describe('audio scheduling and quiet display', () => {
  it.each([-200, 200])('keeps audible boundaries unscored with offset %s at 240 BPM', async offset => {
    const { game, events } = prepare({ ...defaultConfig, bpm: 240, difficulty: 'Easy' }, { offset })
    await game.start()
    const first = 3000
    const back = first + 3000
    const taps = [first + 1750, back, ...[2000, 2250, 2500, 2750].map(t => first + t + offset)]
    taps.sort((a, b) => a - b).forEach(t => game.tap(t))
    vi.advanceTimersByTime(back + 20)
    expect(events.complete).not.toHaveBeenCalled()
    vi.advanceTimersByTime(510)
    expect(summarize(events.complete.mock.calls[0][0].slots).score).toBe(100000)
  })
  it('schedules a stage synchronously after resume and scores without rendering frames', async () => {
    const { game, clock, events } = prepare()
    await game.start()
    expect(clock.sounds.map(s => s.at)).toEqual([3000, 3500, 4000, 4500, 5000, 5500, 6000, 6500, 11000])
    expect(clock.sounds.at(-1)?.kind).toBe('return')
    for (let t = 3000; t <= 11000; t += 500) game.tap(t)
    vi.advanceTimersByTime(11499)
    expect(events.complete).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(summarize(events.complete.mock.calls[0][0].slots).accuracy).toBe(100)
    expect(clock.sounds).toHaveLength(0)
    expect(game.tap(11501)).toBe(false)
  })
  it('keeps the output constant across every silent beat and renders the return', () => {
    for (const bpm of [60, 93, 120, 240]) {
      const plan = timeline(bpm, 32)
      const view = (t: number, practice = false) => viewAt(t, plan, 1, practice, false)
      for (let time = plan.guided[7] + plan.interval * 0.71; time < plan.back; time += 7.3) {
        expect(view(time)).toEqual({ phase: 'quiet', length: 32, stage: 1, value: 0 })
      }
      expect(view(plan.back).phase).toBe('return')
      expect(view(plan.silent[3] + 1, true).phase).toBe('practice')
    }
  })
  it.each([{ mute: true }, { beat: 0 }])('retains the visual guide without audio %o', async change => {
    const { game, clock, events } = prepare(defaultConfig, change)
    await game.start()
    expect(clock.sounds).toHaveLength(0)
    expect(events.frame.mock.calls[0][0].value).toBe(3)
    expect(viewAt(1000, timeline(120, 8), 1, false, false).phase).toBe('guide')
  })
  it('schedules 20 calibration clicks without a return and bypasses the old offset', async () => {
    const { game, clock, events } = prepare('calibration', { offset: -172 })
    await game.start()
    expect(clock.sounds).toHaveLength(20)
    expect(clock.sounds.at(-1)).toEqual({ at: 14400, kind: 'guide' })
    for (let i = 0; i < 20; i++) game.tap(3000 + 600 * i + 35)
    vi.advanceTimersByTime(15000)
    expect(events.estimate).toHaveBeenCalledWith({ median: 35, count: 16 })
    expect(events.complete).not.toHaveBeenCalled()
  })
  it('chains successful endless stages, then finishes at the first miss', async () => {
    const { game, clock, events } = prepare({ ...defaultConfig, mode: 'Endless', difficulty: 'Easy' })
    await game.start()
    let count = 0
    for (const len of [4, 8, 16, 32]) {
      const start = clock.sounds.at(-9)!.at
      expect(clock.sounds.at(-1)!.at).toBe(start + (len + 8) * 500)
      for (let i = 0; i < len; i++) game.tap(start + (8 + i) * 500)
      vi.advanceTimersByTime(clock.sounds.at(-1)!.at - Date.now() + 500)
      count += len
    }
    const start = clock.sounds.at(-9)!.at
    expect(clock.sounds.at(-1)!.at).toBe(start + 20000)
    game.tap(start + 4000)
    game.tap(start + 4500)
    game.tap(start + 4510)
    vi.advanceTimersByTime(8000)
    const result = events.complete.mock.calls[0][0]
    expect(result.stages).toEqual([4, 8, 16, 32, 2])
    expect(result.slots).toHaveLength(count + 2)
    expect(summarize(result.slots).longest).toBe(61)
    expect(clock.sounds).toEqual([])
  })
})

describe('cancellation', () => {
  it.each(['blur', 'pagehide', 'hidden', 'audio', 'exit'])('discards on %s and tears down', async cause => {
    const { game, clock, events } = prepare()
    await game.start()
    vi.advanceTimersByTime(7000)
    if (cause === 'hidden') { doc.hidden = true; doc.dispatchEvent(new Event('visibilitychange')) }
    else if (cause === 'audio') clock.interrupt()
    else if (cause === 'exit') game.stop('exit')
    else win.dispatchEvent(new Event(cause))
    expect(clock.sounds).toHaveLength(0)
    vi.advanceTimersByTime(60000)
    win.dispatchEvent(new Event('blur'))
    expect(events.interrupted).toHaveBeenCalledTimes(1)
    expect(events.complete).not.toHaveBeenCalled()
    expect(vi.getTimerCount()).toBe(0)
  })
  it('never lets a late audio resume resurrect a cancelled session', async () => {
    const { game, clock, events } = prepare()
    let resolve!: () => void
    clock.resume.mockReturnValueOnce(new Promise<void>(ok => { resolve = ok }))
    const starting = game.start()
    game.stop('exit')
    const fresh = prepare(defaultConfig, {}, clock)
    await fresh.game.start()
    resolve()
    await starting
    expect(clock.sounds).toHaveLength(9)
    vi.advanceTimersByTime(12000)
    expect(events.complete).not.toHaveBeenCalled()
    expect(fresh.events.complete).toHaveBeenCalledTimes(1)
  })
  it('recovers if an audio device refuses to start', async () => {
    const { game, clock, events } = prepare()
    clock.resume.mockRejectedValue(new Error('blocked'))
    await game.start()
    expect(events.interrupted).toHaveBeenCalledWith('blocked')
    expect(clock.sounds).toEqual([])
  })
})
describe('browser adapters', () => {
  it('rejects repeats, modifiers, and secondary contacts', () => {
    const event = { code: 'KeyZ', repeat: false, isComposing: false, ctrlKey: false, altKey: false, metaKey: false }
    expect(acceptsKey(event, defaults().keys)).toBe(true)
    for (const field of ['repeat', 'isComposing', 'ctrlKey', 'altKey', 'metaKey']) {
      expect(acceptsKey({ ...event, [field]: true }, defaults().keys)).toBe(false)
    }
    expect(acceptsPointer({ isPrimary: true, button: 0 })).toBe(true)
    expect(acceptsPointer({ isPrimary: false, button: 0 })).toBe(false)
    expect(acceptsPointer({ isPrimary: true, button: 2 })).toBe(false)
  })
  it('maps an event to the audible sample, with a latency fallback', () => {
    const ctx = {
      currentTime: 4, outputLatency: 0.012, baseLatency: 0.008,
      getOutputTimestamp: () => ({ performanceTime: 50000, contextTime: 3.95 }),
    }
    expect(toAudioMs(ctx, 50010, 50025)).toBe(3960)
    expect(toAudioMs({ ...ctx, getOutputTimestamp: () => ({}) }, 50010, 50025)).toBe(3965)
    expect(eventTimeMs(1700000000190, 1700000000000)).toBe(190)
    expect(eventTimeMs(85, 1700000000000)).toBe(85)
  })
  it('renders fresh, finite, bounded, short sound waves with a distinct return', () => {
    const back = synthesize(48000, 'return', 'Pulse')
    for (const voice of voices) {
      const samples = synthesize(48000, 'guide', voice)
      expect(samples.every(x => Math.abs(x) <= 1)).toBe(true)
      expect(Math.max(...samples)).toBeGreaterThan(0.2)
      expect(samples.length / 48000).toBeLessThan(0.125)
      expect(samples.length).toBeLessThan(back.length)
    }
  })
})
