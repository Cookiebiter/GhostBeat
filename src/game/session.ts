import type { SoundClock } from './audio'
import type { Attempt, Settings } from './profile'
import {
  COUNT_IN, GUIDE, TapGrid, calibration, calibrationResult, lengths, nextLength, timeline,
  type Estimate, type GameConfig, type Slot, type Timeline,
} from './rules'

export type Phase = 'opening' | 'count' | 'guide' | 'vanish' | 'quiet' | 'practice' |
  'return' | 'warmup' | 'calibrate' | 'break'
export type Frame = { phase: Phase; value: number; stage: number; length: number }
export type StopReason = 'exit' | 'focus' | 'audio' | 'blocked'
export type Destination = GameConfig | 'calibration'
export type SessionEvents = {
  frame: (frame: Frame) => void
  interrupted: (reason: StopReason) => void
  complete: (attempt: Attempt) => void
  estimate: (result: Estimate) => void
}

const INPUT_GRACE = 55
const RETURN_HOLD = 500
const INTERMISSION = 2200

/** Pure display state. Nothing about the changing phase or progress of hidden
 * targets reaches the renderer between fade-out and return. */
export function viewAt(t: number, grid: Timeline, stage: number, guidedPractice: boolean, calibrating: boolean): Frame {
  const length = grid.silent.length
  const frame = (phase: Phase, value = 0): Frame => ({ phase, value, stage, length })
  if (t < 0) return stage > 1 ? frame('break') : frame('count', Math.min(3, Math.ceil(-t / 1000)))
  const beat = Math.floor(t / grid.interval)
  if (calibrating) {
    return beat < calibration.warmup ? frame('warmup', beat + 1)
      : frame('calibrate', Math.min(calibration.count, beat - calibration.warmup + 1))
  }
  if (t >= grid.back) return frame('return')
  if (beat < GUIDE - 1) return frame('guide', beat + 1)
  if (!guidedPractice) {
    const last = grid.guided[GUIDE - 1]
    return t < last + grid.interval * 0.48 ? frame('vanish', GUIDE) : frame('quiet')
  }
  return beat < GUIDE ? frame('guide', GUIDE) : frame('practice', beat - GUIDE + 1)
}

/** Input decisions are shared by the test pad, game and calibration. */
export function acceptsKey(event: Pick<KeyboardEvent, 'repeat' | 'code' | 'isComposing' | 'ctrlKey' | 'metaKey' | 'altKey'>, keys: string[]) {
  return !event.repeat && !event.isComposing && !event.ctrlKey && !event.metaKey && !event.altKey && keys.includes(event.code)
}
export function acceptsPointer(event: Pick<PointerEvent, 'button' | 'isPrimary'>) {
  return event.button === 0 && event.isPrimary
}

export class Session {
  private dead = false
  private running = false
  private firstClick = 0
  private stage = 1
  private plan!: Timeline
  private grid!: TapGrid
  private judged = 0
  private stages: number[] = []
  private earlier: Slot[] = []
  private lastView?: Frame
  private timer?: ReturnType<typeof setTimeout>
  private animation = 0
  private detachAudio?: () => void

  constructor(
    private clock: SoundClock,
    private target: Destination,
    private settings: Settings,
    private events: SessionEvents,
  ) {}

  /** Call directly from the Play / Retry gesture so resume is never delayed by a render. */
  async start() {
    if (this.dead || this.running || this.timer) return
    this.clock.silence()
    window.addEventListener('blur', this.loseFocus)
    window.addEventListener('pagehide', this.loseFocus)
    document.addEventListener('visibilitychange', this.hidden)
    window.addEventListener('keydown', this.escape)
    if (document.hidden) return this.stop('focus')
    this.timer = setTimeout(() => this.stop('blocked'), 5000)
    try {
      await this.clock.resume()
      if (this.dead) return
      clearTimeout(this.timer)
      this.detachAudio = this.clock.onInterruption(() => this.stop('audio'))
      if (this.dead) { this.detachAudio(); return }
      this.running = true
      const count = this.target === 'calibration' ? calibration.count : lengths[this.target.difficulty]
      this.begin(count, COUNT_IN)
      this.render()
    } catch {
      this.stop('blocked')
    }
  }

  private begin(count: number, delay: number) {
    const exercise = this.target === 'calibration'
    this.plan = timeline(this.target === 'calibration' ? calibration.bpm : this.target.bpm, count)
    this.grid = new TapGrid(this.plan.interval, exercise ? calibration.warmup : GUIDE, count,
      exercise ? 0 : this.settings.offset)
    this.judged = 0
    this.firstClick = this.clock.now() + delay
    // The entire stage is scheduled in advance, independently of UI frame rate.
    if (!this.settings.mute && this.settings.beat > 0) {
      const clicks = exercise ? calibration.warmup + calibration.count : GUIDE
      for (let i = 0; i < clicks; i++) {
        this.clock.schedule(this.firstClick + i * this.plan.interval, 'guide', this.settings)
      }
      if (!exercise) this.clock.schedule(this.firstClick + this.plan.back, 'return', this.settings)
    }
    this.check()
  }

  // Rendering has no authority to schedule audio or grade an input.
  private render = () => {
    if (this.dead) return
    const frame = viewAt(this.clock.now() - this.firstClick, this.plan, this.stage,
      this.target !== 'calibration' && this.target.mode === 'Practice' && this.target.practiceGuide,
      this.target === 'calibration')
    if (frame.phase !== this.lastView?.phase || frame.value !== this.lastView?.value || frame.stage !== this.lastView?.stage) {
      this.lastView = frame
      this.events.frame(frame)
    }
    this.animation = requestAnimationFrame(this.render)
  }

  tap(timestamp: number) {
    if (!this.running || this.dead) return false
    const elapsed = this.clock.now(timestamp) - this.firstClick
    if (elapsed < 0) return false
    // At very fast tempos the offset can exceed half a beat. Protect taps
    // exactly on an audible boundary (the Perfect window) from counting as
    // a second tap in an adjacent silent slot. Calibration always uses raw taps.
    if (this.target !== 'calibration' && (
      Math.abs(elapsed - this.plan.back) <= 20 ||
      Math.abs(elapsed - this.plan.guided[GUIDE - 1]) <= 20
    )) return true
    this.grid.tap(elapsed)
    return true
  }

  private check = () => {
    if (this.dead) return
    if (document.hidden) return this.stop('focus')
    const elapsed = this.clock.now() - this.firstClick
    const close = (index: number) => this.grid.closes(index) + INPUT_GRACE
    const waitUntil = (time: number) => {
      // Recheck the audio clock on wake, including after stalls or slow timers.
      this.timer = setTimeout(this.check, Math.max(1, Math.min(500, time - elapsed)))
    }
    if (this.target === 'calibration') {
      const end = close(this.grid.size - 1)
      if (elapsed < end) return waitUntil(end)
      this.dispose()
      return this.events.estimate(calibrationResult(this.grid))
    }
    if (this.target.mode === 'Endless') {
      while (this.judged < this.grid.size) {
        if (elapsed < close(this.judged)) return waitUntil(close(this.judged))
        const slot = this.grid.slot(this.judged++)
        this.earlier.push(slot)
        if (slot.grade === 'Miss') {
          this.stages.push(this.judged)
          return this.finish(this.target, this.earlier)
        }
      }
    }
    const end = Math.max(this.plan.back + RETURN_HOLD, close(this.grid.size - 1))
    if (elapsed < end) return waitUntil(end)
    this.stages.push(this.grid.size)
    if (this.target.mode === 'Endless') {
      this.stage++
      return this.begin(nextLength(this.grid.size), INTERMISSION)
    }
    this.finish(this.target, this.grid.scores())
  }

  private finish(config: GameConfig, slots: Slot[]) {
    this.dispose()
    this.events.complete({ config, slots, stages: this.stages, completedAt: new Date().toISOString() })
  }
  private escape = (e: KeyboardEvent) => {
    if (e.code === 'Escape' && !e.repeat) {
      e.preventDefault()
      this.stop('exit')
    }
  }
  private hidden = () => { if (document.hidden) this.stop('focus') }
  private loseFocus = () => this.stop('focus')

  stop(reason: StopReason) {
    if (this.dead) return
    this.dispose()
    this.events.interrupted(reason)
  }
  dispose() {
    if (this.dead) return
    this.dead = true
    this.running = false
    clearTimeout(this.timer)
    cancelAnimationFrame(this.animation)
    this.detachAudio?.()
    this.clock.silence()
    window.removeEventListener('blur', this.loseFocus)
    window.removeEventListener('pagehide', this.loseFocus)
    document.removeEventListener('visibilitychange', this.hidden)
    window.removeEventListener('keydown', this.escape)
  }
}
