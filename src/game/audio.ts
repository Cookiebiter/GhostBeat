import type { Settings } from './profile'

export type Sound = 'guide' | 'return' | 'ui'
export type Voice = Settings['voice']
export const supportsAudio = typeof AudioContext === 'function'

export interface SoundClock {
  resume(): Promise<void>
  now(eventTime?: number): number
  schedule(at: number, sound: Sound, settings: Settings): void
  silence(): void
  onInterruption(handler: () => void): () => void
}

/** DOM event timestamps and performance.now normally share an origin.
 * Older WebKit may report an absolute timestamp. */
export function eventTimeMs(stamp: number, timeOrigin: number) {
  return stamp > 1e12 ? stamp - timeOrigin : stamp
}

export function toAudioMs(ctx: Pick<AudioContext, 'getOutputTimestamp' | 'currentTime' | 'outputLatency' | 'baseLatency'>,
  time: number, now: number) {
  const out = ctx.getOutputTimestamp?.()
  const at = out?.performanceTime
  const position = out?.contextTime
  if (at !== undefined && position !== undefined && at > 0 && position > 0 && Math.abs(now - at) < 1000) {
    return position * 1000 + time - at
  }
  const latency = (ctx.outputLatency || 0) + (ctx.baseLatency || 0)
  return (ctx.currentTime - latency) * 1000 + time - now
}

/** All sounds have a short attack, a decaying body and a click-free tail.
 * The returning note is one brighter chord, with a single onset. */
export function synthesize(rate: number, kind: Sound, voice: Voice) {
  const duration = kind === 'ui' ? 0.055 : kind === 'return' ? 0.205 : 0.105
  const samples = new Float32Array(Math.ceil(rate * duration))
  const tau = 2 * Math.PI
  let seed = 2441
  for (let i = 0; i < samples.length; i++) {
    const t = i / rate
    const sine = (hz: number) => Math.sin(tau * hz * t)
    const decay = (seconds: number) => Math.exp(-t / seconds)
    const attack = Math.min(t / 0.0009, 1) * Math.min(1, (duration - t) / 0.005)
    let value: number
    if (kind === 'ui') {
      value = sine(660) * decay(0.012) * 0.5
    } else if (kind === 'return') {
      value = (0.5 * sine(1046.5) + 0.27 * sine(1568) + 0.21 * sine(2093)) * decay(0.056)
    } else if (voice === 'Glass') {
      value = (0.65 * sine(1320) + 0.2 * sine(2710) + 0.1 * sine(3310)) * decay(0.032)
    } else if (voice === 'Wood') {
      value = (0.56 * sine(530) + 0.34 * sine(1220) + 0.1 * sine(2410)) * decay(0.017)
    } else if (voice === 'Snap') {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      value = (0.65 * (seed / 2147483648 - 1) + 0.35 * sine(1460)) * decay(0.012)
    } else {
      value = (0.82 * sine(880) + 0.18 * sine(1760)) * decay(0.019)
    }
    samples[i] = 0.65 * attack * value
  }
  return samples
}

class BrowserAudio implements SoundClock {
  private context?: AudioContext
  private buffers = new Map<string, AudioBuffer>()
  private sources = new Map<AudioBufferSourceNode, GainNode>()
  private version = 0

  async resume() {
    if (!supportsAudio) return // Visual-only mode on browsers without Web Audio.
    if (!this.context || this.context.state === 'closed') {
      this.context = new AudioContext({ latencyHint: 'interactive' })
      this.buffers.clear()
    }
    if (this.context.state !== 'running') await this.context.resume()
    if (this.context.state !== 'running') throw new Error('Audio interrupted')
  }

  now(eventTime?: number) {
    const now = performance.now()
    const time = eventTime === undefined ? now : eventTimeMs(eventTime, performance.timeOrigin)
    if (!supportsAudio) return time
    return toAudioMs(this.context!, time, now)
  }

  onInterruption(handler: () => void) {
    if (!supportsAudio) return () => {}
    const ctx = this.context!
    const check = () => { if (ctx.state !== 'running') handler() }
    ctx.addEventListener('statechange', check)
    check()
    return () => ctx.removeEventListener('statechange', check)
  }

  schedule(at: number, kind: Sound, settings: Settings) {
    const volume = kind === 'ui' ? settings.ui : settings.beat
    if (!supportsAudio || settings.mute || !volume) return
    const ctx = this.context!
    const id = kind + settings.voice
    let buffer = this.buffers.get(id)
    if (!buffer) {
      const samples = synthesize(ctx.sampleRate, kind, settings.voice)
      buffer = ctx.createBuffer(1, samples.length, ctx.sampleRate)
      buffer.getChannelData(0).set(samples)
      this.buffers.set(id, buffer)
    }
    const source = ctx.createBufferSource()
    const gain = ctx.createGain()
    source.buffer = buffer
    gain.gain.value = volume / 100
    source.connect(gain).connect(ctx.destination)
    this.sources.set(source, gain)
    source.onended = () => {
      this.sources.delete(source)
      source.disconnect()
      gain.disconnect()
    }
    source.start(Math.max(at / 1000, ctx.currentTime))
  }

  silence() {
    this.version++
    for (const [node, gain] of this.sources) {
      node.onended = null
      node.stop()
      node.disconnect()
      gain.disconnect()
    }
    this.sources.clear()
  }

  async preview(kind: 'ui' | 'guide', settings: Settings) {
    if (!supportsAudio || settings.mute || !(kind === 'ui' ? settings.ui : settings.beat)) return true
    const version = this.version
    try {
      await this.resume()
      if (version === this.version) this.schedule(this.context!.currentTime * 1000, kind, settings)
      return true
    } catch { return false }
  }
}
export const audio = new BrowserAudio()
