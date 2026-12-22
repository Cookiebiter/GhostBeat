import { describe, expect, it } from 'vitest'
import {
  GUIDE, TapGrid, activeConfig, calibrationResult, daily, defaultConfig, grade, lengths, nearest,
  nextLength, rank, summarize, takeaway, tempo, timeline, utcDay,
} from '../src/game/rules'

function run(errors: (number | null)[], bpm = 120, offset = 0) {
  const grid = new TapGrid(60000 / bpm, GUIDE, errors.length, offset)
  errors.forEach((error, i) => {
    if (error !== null) grid.tap(grid.interval * (GUIDE + i) + error)
  })
  return summarize(grid.scores())
}

describe('tempo and timeline', () => {
  it('matches the complete 120 BPM example', () => {
    expect(timeline(120, lengths.Normal)).toEqual({
      interval: 500, guided: [0, 500, 1000, 1500, 2000, 2500, 3000, 3500],
      silent: [4000, 4500, 5000, 5500, 6000, 6500, 7000, 7500], back: 8000,
    })
  })
  it('limits BPM to whole numbers', () => {
    expect([59, 72.7, 205.3, 245, NaN].map(tempo)).toEqual([60, 73, 205, 240, 120])
  })
  it('respects the grid at every tempo and length, even on half beats', () => {
    for (let bpm = 60; bpm <= 240; bpm++) {
      for (const length of Object.values(lengths)) {
        const { interval, guided, silent, back } = timeline(bpm, length)
        const grid = new TapGrid(interval, GUIDE, length)
        for (const time of [...guided, ...silent, back]) grid.tap(time)
        expect(summarize(grid.scores()).score).toBe(100000)
        for (let i = 7; i < GUIDE + length; i++) {
          const mid = i * interval + interval / 2
          expect(nearest(mid, interval)).toBe(i + 1)
          expect(nearest(mid - 0.00001, interval)).toBe(i)
        }
      }
    }
  })
  it('deals with an offset beyond half a beat and waits for late inputs', () => {
    const grid = new TapGrid(250, 8, 4, 200)
    grid.tap(2950)
    grid.tap(3200)
    expect(grid.slot(3).grade).toBe('Perfect')
    expect(grid.closes(3)).toBe(3075)
  })
  it('ignores guide, return and post-return taps', () => {
    const grid = new TapGrid(250, 8, 4)
    for (const time of [1874.99, 2000, 2250, 2500, 2750, 2875, 3000, 3100]) grid.tap(time)
    expect(summarize(grid.scores()).accuracy).toBe(100)
  })
})
describe('scoring', () => {
  it('keeps exact grade endpoints inclusive on fractional timelines', () => {
    for (let bpm = 60; bpm <= 240; bpm++) {
      const period = 60000 / bpm
      for (let index = 8; index < 40; index++) {
        const target = index * period
        for (const [limit, expected, outside] of [
          [20, 'Perfect', 'Great'], [40, 'Great', 'Good'], [70, 'Good', 'Bad'], [100, 'Bad', 'Miss'],
        ] as const) {
          for (const sign of [-1, 1]) {
            const exact = target + sign * limit
            if (grade(exact, target) !== expected || grade(exact + sign * 0.000001, target) !== outside) {
              throw new Error(`Boundary failure at ${bpm} BPM, target ${index}, ${sign * limit} ms`)
            }
          }
        }
      }
    }
  })
  it.each([
    [0, 'Perfect'], [20, 'Perfect'], [20.00001, 'Great'], [40, 'Great'], [40.01, 'Good'],
    [70, 'Good'], [70.00001, 'Bad'], [100, 'Bad'], [100.00001, 'Miss'],
  ] as const)('grades both signs of %s ms before rounding', (error, expected) => {
    expect(grade(error)).toBe(expected)
    expect(grade(-error)).toBe(expected)
  })
  it.each([[100, 'S+'], [98, 'S+'], [97.9999, 'S'], [95, 'S'], [94.999, 'A'],
    [90, 'A'], [89.999, 'B'], [80, 'B'], [79.999, 'C'], [70, 'C'], [69.999, 'D'],
    [60, 'D'], [59.999, 'F']] as const)('ranks raw accuracy %s', (acc, expected) => {
    expect(rank(acc)).toBe(expected)
  })
  it('scores one perfect round and one with a missing tap', () => {
    expect(run(Array(8).fill(0))).toMatchObject({ accuracy: 100, score: 100000, longest: 8, rank: 'S+' })
    expect(run([0, 0, 0, null, 0, 0, 0, 0])).toMatchObject({
      accuracy: 87.5, score: 87500, rank: 'B', longest: 4,
    })
    expect(run([0, 0, 0, 0, 0, 0, 0, null]).score).toBe(87500)
    expect(run([0, 0, 21]).score).toBe(93333)
  })
  it('uses gaps and nulls when the player never taps', () => {
    expect(run(Array(8).fill(null))).toMatchObject({
      counts: { Miss: 8 }, score: 0, rank: 'F', longest: 0, trend: null, offset: null, mae: null,
    })
  })
  it('invalidates duplicate events and out-of-window hits even at max speed', () => {
    const grid = new TapGrid(250, 8, 4)
    for (const t of [2000, 2000.001, 2250, 2250, 2620, 2750]) grid.tap(t)
    expect(grid.scores().map(s => s.reason)).toEqual(['Multiple taps', 'Multiple taps', 'Outside window', undefined])
    expect(summarize(grid.scores())).toMatchObject({ score: 25000, longest: 1, valid: 1, slope: null })
  })
})
describe('offset and drift', () => {
  it('separates a steady late offset from a change of tempo', () => {
    const result = run([35, 35, 35, 35])
    expect(result).toMatchObject({ trend: 'Steady', late: 4, mae: 35, offset: 35, slope: 0 })
    expect(takeaway(result)).toContain('35 ms late')
    expect(run([0, 10, 20, 30])).toMatchObject({ trend: 'Slowing down', slope: 10, offset: 15 })
    expect(run([0, -10, -20, -30])).toMatchObject({ trend: 'Speeding up', slope: -10 })
    expect(run([35, 35, 35, 35], 120, 35)).toMatchObject({ accuracy: 100, offset: 0, mae: 0, late: 0 })
  })
  it('uses original indices, valid hits only, with an exclusive steady threshold', () => {
    expect(run([-20, null, 0, 10, 110, 30])).toMatchObject({ early: 1, late: 2, slope: 10, mae: 15, offset: 5 })
    expect(run([0, 2, 4, 6]).trend).toBe('Slowing down')
    expect(run([0, -2, -4, -6]).trend).toBe('Speeding up')
    expect(run([0, 1.9, 3.8, 5.7]).trend).toBe('Steady')
  })
  it('calibrates against 16 raw clicks after 4 warmups, one tap per click', () => {
    const grid = new TapGrid(600, 4, 16)
    for (let i = 0; i < 15; i++) grid.tap(i * 600 + 35)
    expect(calibrationResult(grid)).toEqual({ count: 11, median: null })
    grid.tap(15 * 600 - 99)
    expect(calibrationResult(grid)).toEqual({ count: 12, median: 35 })
    grid.tap(15 * 600 + 2)
    expect(calibrationResult(grid).median).toBeNull()
    grid.tap(16 * 600 + 36)
    grid.tap(17 * 600 + 37)
    expect(calibrationResult(grid)).toEqual({ count: 13, median: 35 })
  })
})
describe('special modes', () => {
  it('uses UTC for deterministic daily settings', () => {
    const day = utcDay(new Date('2026-12-23T02:00:00+03:00'))
    expect(day).toBe('2026-12-22')
    expect(activeConfig({ ...defaultConfig, mode: 'Daily', bpm: 61 }, day)).toEqual(daily(day))
    expect(daily('2026-12-23').bpm).not.toBe(daily(day).bpm)
  })
  it('starts endless at four and doubles to a cap of 32', () => {
    expect(activeConfig({ ...defaultConfig, mode: 'Endless' }).difficulty).toBe('Easy')
    expect([4, 8, 16, 32, 32].map(nextLength)).toEqual([8, 16, 32, 32, 32])
  })
})
