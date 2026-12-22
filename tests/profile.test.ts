import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  blank, defaults, getBest, loadLibrary, loadSelection, loadSettings, persist, recordKey, saveAttempt, storage, unlocked, type Attempt,
} from '../src/game/profile'
import { activeConfig, daily, defaultConfig, lengths, summarize, type GameConfig, type Slot } from '../src/game/rules'
import { describe as configText, textResult } from '../src/game/share'

const hit: Slot = { grade: 'Perfect', error: 1 }
const miss: Slot = { grade: 'Miss', reason: 'No tap', error: null }
function attempt(config: GameConfig = defaultConfig, slots?: Slot[]): Attempt {
  const length = lengths[config.difficulty]
  return { config, slots: slots ?? Array(length).fill(hit), stages: [slots?.length ?? length], completedAt: new Date().toISOString() }
}
const old = () => saveAttempt(blank(), attempt()).next
afterEach(() => vi.unstubAllGlobals())

describe('records and achievements', () => {
  it('separates mode, BPM, silent length and UTC date', () => {
    const history = old()
    const day = daily('2026-01-30')
    expect(getBest(history, defaultConfig)?.score).toBe(100000)
    for (const selection of [
      { bpm: 119 }, { difficulty: 'Easy' }, { mode: 'Practice' }, { mode: 'Endless' }, { mode: 'Daily' },
    ] as const) expect(getBest(history, { ...defaultConfig, ...selection })).toBeUndefined()
    const updated = saveAttempt(history, attempt(day)).next
    expect(getBest(updated, day)?.score).toBe(100000)
    expect(getBest(updated, { ...day, day: '2026-02-01' })).toBeUndefined()
    expect(recordKey(day)).toContain('2026-01-30')
  })
  it('keeps practice in recent plays without competitive records', () => {
    const practice = { ...defaultConfig, mode: 'Practice' } as const
    const { next, personalBest } = saveAttempt(blank(), attempt(practice))
    expect(next.bests).toEqual({})
    expect(next.history[0].config).toEqual(practice)
    expect(personalBest).toBe(false)
  })
  it('keeps the longest streak in endless even when a shorter run has higher accuracy', () => {
    const config = activeConfig({ ...defaultConfig, mode: 'Endless' })
    const long = attempt(config, [...Array(10).fill({ grade: 'Bad', error: 95 }), miss])
    const previous = saveAttempt(blank(), long).next
    const { next, personalBest } = saveAttempt(previous, attempt(config, [hit, hit, hit, miss]))
    expect(personalBest).toBe(false)
    expect(getBest(next, config)?.streak).toBe(10)
    expect(next.history[0].streak).toBe(3)
  })
  it('retains records independently of the bounded history and grants each reward only once', () => {
    const first = saveAttempt(blank(), attempt())
    expect(first.rewards).toEqual(['Sunset theme', 'Aurora theme', 'Perfect apparition'])
    expect(saveAttempt(first.next, attempt()).rewards).toEqual([])
    let lib = first.next
    for (let i = 0; i < 110; i++) lib = saveAttempt(lib, attempt(defaultConfig, Array(8).fill(miss))).next
    expect(lib.history).toHaveLength(100)
    expect(lib.progress.rounds).toBe(111)
    expect(getBest(lib, defaultConfig)?.score).toBe(100000)
    expect(unlocked('nova', lib.progress)).toBe(false)
    expect(saveAttempt(lib, attempt({ ...defaultConfig, difficulty: 'Hard' })).rewards).toEqual(['Supernova theme'])
  })
})
describe('persistence and sharing', () => {
  it('preserves valid preferences and falls back when storage is blocked or corrupt', () => {
    const progress = blank().progress
    expect(persist(storage.settings, defaults())).toBe(false)
    vi.stubGlobal('localStorage', { getItem: () => '{oops' })
    expect(loadSettings(progress)).toEqual(defaults())
    expect(loadSelection()).toEqual(defaultConfig)
    expect(loadLibrary()).toEqual(blank())
    vi.stubGlobal('localStorage', { getItem: () => JSON.stringify({
      theme: 'nova', ui: 900, beat: 21, offset: -888, keys: ['KeyA','KeyA','KeyB'],
    }) })
    expect(loadSettings(progress)).toMatchObject({ theme: 'spectral', ui: 100, offset: -200, keys: defaults().keys, beat: 21 })
  })
  it('round-trips settings, selections and records without changing other keys', () => {
    const map = new Map<string, string>()
    vi.stubGlobal('localStorage', { getItem: (k: string) => map.get(k), setItem: (k: string, v: string) => map.set(k, v) })
    const lib = old()
    const next = { ...defaults(), offset: 74, mute: true, beat: 7, theme: 'sorbet' } as const
    persist(storage.settings, next)
    persist(storage.selection, { ...defaultConfig, bpm: 63 })
    persist(storage.library, lib)
    expect(loadSettings(lib.progress)).toEqual(next)
    expect(loadSelection().bpm).toBe(63)
    expect(loadLibrary()).toEqual(lib)
    persist(storage.settings, defaults())
    expect(loadLibrary()).toEqual(lib)
    expect(loadSelection().bpm).toBe(63)
  })
  it('includes the exact daily date and earned result in shared output', () => {
    const a = attempt(daily('2026-12-31'))
    expect(configText(a)).toContain('2026-12-31 UTC')
    const text = textResult(a, summarize(a.slots))
    expect(text).toContain('100,000/100,000')
    expect(text).toContain('S+')
    expect(text).toContain('2026-12-31 UTC')
  })
})
