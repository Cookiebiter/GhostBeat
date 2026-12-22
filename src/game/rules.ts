/** Times in this module are milliseconds relative to the first guided click. */
export const lengths = { Easy: 4, Normal: 8, Hard: 16, Insane: 32 } as const
export type Difficulty = keyof typeof lengths
export const difficulties = Object.keys(lengths) as Difficulty[]
export const modes = ['Standard', 'Practice', 'Endless', 'Daily'] as const
export type Mode = typeof modes[number]
export type GameConfig = {
  mode: Mode
  bpm: number
  difficulty: Difficulty
  practiceGuide: boolean
  day?: string
}
export const defaultConfig: GameConfig = {
  mode: 'Standard', bpm: 120, difficulty: 'Normal', practiceGuide: true,
}
export const GUIDE = 8
export const COUNT_IN = 3000
export const calibration = { bpm: 100, warmup: 4, count: 16, minimum: 12 } as const

export function clamp(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n))
}

export function tempo(n: number) {
  return Number.isFinite(n) ? clamp(Math.round(n), 60, 240) : defaultConfig.bpm
}

export function utcDay(date = new Date()) {
  return date.toISOString().slice(0, 10)
}

/** The UTC day alone seeds both choices. No locale, time zone or server state. */
export function daily(day: string): GameConfig {
  const index = Math.floor(Date.parse(day + 'T00:00:00Z') / 86400000)
  const tempos = [100, 150, 90, 130, 115, 160, 105, 140, 120, 95, 155, 110, 135]
  return {
    mode: 'Daily', bpm: tempos[index % tempos.length],
    difficulty: difficulties[(index + Math.floor(index / 7)) % 4], day, practiceGuide: false,
  }
}

export function activeConfig(selection: GameConfig, day = utcDay()): GameConfig {
  if (selection.mode === 'Daily') return daily(day)
  return {
    mode: selection.mode, bpm: tempo(selection.bpm),
    difficulty: selection.mode === 'Endless' ? 'Easy' : selection.difficulty,
    practiceGuide: selection.mode === 'Practice' && selection.practiceGuide,
  }
}

export function timeline(bpm: number, count: number) {
  const interval = 60000 / bpm
  return {
    interval,
    guided: Array.from({ length: GUIDE }, (_, i) => i * interval),
    silent: Array.from({ length: count }, (_, i) => (i + GUIDE) * interval),
    back: (GUIDE + count) * interval,
  }
}
export type Timeline = ReturnType<typeof timeline>

export const points = { Perfect: 100, Great: 80, Good: 50, Bad: 20, Miss: 0 } as const
export type Grade = keyof typeof points
export const grades = Object.keys(points) as Grade[]
export type Slot = {
  grade: Grade
  error: number | null
  reason?: 'No tap' | 'Multiple taps' | 'Outside window'
}
export function grade(tap: number, target = 0): Grade {
  // Compare directly to the endpoints. Subtracting a fractional target first
  // can turn its exact +40 ms boundary into 40.000000000000455 ms.
  if (tap >= target - 20 && tap <= target + 20) return 'Perfect'
  if (tap >= target - 40 && tap <= target + 40) return 'Great'
  if (tap >= target - 70 && tap <= target + 70) return 'Good'
  if (tap >= target - 100 && tap <= target + 100) return 'Bad'
  return 'Miss'
}
export function rank(accuracy: number) {
  if (accuracy >= 98) return 'S+'
  if (accuracy >= 95) return 'S'
  if (accuracy >= 90) return 'A'
  if (accuracy >= 80) return 'B'
  if (accuracy >= 70) return 'C'
  if (accuracy >= 60) return 'D'
  return 'F'
}

/** Choose the nearest target on the entire grid before checking its role.
 * A few ulps account for non-integral beat periods at exact midpoints. */
export function nearest(t: number, interval: number) {
  const position = t / interval
  return Math.floor(position + 0.5 + 4 * Number.EPSILON * Math.max(1, Math.abs(position)))
}

/** Store only the first corrected timestamp and a count per slot. */
export class TapGrid {
  private counts: number[]
  private times: number[]

  constructor(
    readonly interval: number,
    readonly first: number,
    readonly size: number,
    readonly offset = 0,
  ) {
    this.counts = Array(size).fill(0)
    this.times = Array(size).fill(0)
  }

  tap(time: number) {
    if (!Number.isFinite(time)) return
    const corrected = time - this.offset
    const target = nearest(corrected, this.interval)
    const index = target - this.first
    if (index < 0 || index >= this.size) return
    if (this.counts[index]++ === 0) this.times[index] = corrected
  }

  /** The raw half-open window ends here, including the saved offset. */
  closes(index: number) {
    return (this.first + index + 0.5) * this.interval + this.offset
  }

  singleErrors() {
    return this.times.flatMap((t, i) => this.counts[i] === 1 ? [t - (this.first + i) * this.interval] : [])
  }

  slot(index: number): Slot {
    const count = this.counts[index]
    if (count !== 1) return { grade: 'Miss', error: null, reason: count ? 'Multiple taps' : 'No tap' }
    const target = (this.first + index) * this.interval
    const error = this.times[index] - target
    const result = grade(this.times[index], target)
    return result === 'Miss'
      ? { grade: 'Miss', error: null, reason: 'Outside window' }
      : { grade: result, error }
  }

  scores() {
    return this.counts.map((_, i) => this.slot(i))
  }
}

export function calibrationResult(grid: TapGrid) {
  const errors = grid.singleErrors().sort((a, b) => a - b)
  const count = errors.length
  const mid = Math.floor(count / 2)
  const median = count < calibration.minimum ? null :
    Math.round(count % 2 ? errors[mid] : (errors[mid - 1] + errors[mid]) / 2)
  return { count, median }
}
export type Estimate = ReturnType<typeof calibrationResult>

export function summarize(slots: Slot[]) {
  const counts = { Perfect: 0, Great: 0, Good: 0, Bad: 0, Miss: 0 }
  let total = 0, combo = 0, longest = 0, early = 0, late = 0
  let n = 0, sumX = 0, sumY = 0, abs = 0, sumXY = 0, sumXX = 0
  slots.forEach(({ grade, error }, i) => {
    counts[grade]++
    total += points[grade]
    combo = grade === 'Miss' ? 0 : combo + 1
    longest = Math.max(longest, combo)
    if (error === null || grade === 'Miss') return
    const x = i + 1 // Retain original positions across gaps.
    if (error < 0) early++
    if (error > 0) late++
    n++
    sumX += x
    sumY += error
    abs += Math.abs(error)
    sumXY += x * error
    sumXX += x * x
  })
  const accuracy = slots.length ? total / slots.length : 0
  const slope = n < 4 ? null : (n * sumXY - sumX * sumY) / (n * sumXX - sumX * sumX)
  return {
    accuracy, score: Math.round(accuracy * 1000), rank: rank(accuracy),
    counts, longest, early, late, valid: n,
    offset: n ? sumY / n : null, mae: n ? abs / n : null, slope,
    trend: slope === null ? null : Math.abs(slope) < 2 ? 'Steady' : slope > 0 ? 'Slowing down' : 'Speeding up',
  }
}
export type Stats = ReturnType<typeof summarize>

export function signed(n: number, precision = 1) {
  const value = Number(n.toFixed(precision))
  return (value > 0 ? '+' : value < 0 ? '−' : '') + Math.abs(value)
}
export const percent = (n: number) => Number(n.toFixed(2)) + '%'
export const number = (n: number) => n.toLocaleString('en-US')

export function takeaway({ trend, offset, slope }: Stats) {
  if (offset === null) return 'No hits within 100 ms. Tap along with the first eight beats and keep going when the ghost disappears.'
  const timing = Math.abs(offset) < 0.5 ? 'right on time' :
    `${Math.round(Math.abs(offset))} ms ${offset < 0 ? 'early' : 'late'}`
  if (!trend || slope === null) return `You tapped ${timing} on average. Land four hits to see your tempo trend.`
  if (trend === 'Steady') return `You kept a steady tempo and tapped ${timing} on average.`
  return `You ${slope > 0 ? 'slowed down' : 'sped up'} by ${Number(Math.abs(slope).toFixed(1))} ms per beat. You tapped ${timing} on average.`
}

export function nextLength(current: number) {
  return Math.min(current * 2, 32)
}
