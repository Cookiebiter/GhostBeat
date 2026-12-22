import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from 'react'
import { LogOut, RotateCcw, X } from 'lucide-react'
import { acceptsKey, acceptsPointer, type Destination, type Frame, type Session, type StopReason } from '../game/session'
import { type Settings } from '../game/profile'
import { calibration, GUIDE } from '../game/rules'
import { Ghost, Orb, Wordmark } from './Art'
import { Keycaps } from './Common'

type PlayProps = { target: Destination; frame: Frame; settings: Settings; session: RefObject<Session | null> }
export function PlaySurface({ target, frame, settings, session }: PlayProps) {
  const zone = useRef<HTMLButtonElement>(null)
  const [ripple, setRipple] = useState(0)
  const { phase, value, stage, length } = frame
  const exercise = target === 'calibration'
  const bpm = exercise ? calibration.bpm : target.bpm
  const endless = !exercise && target.mode === 'Endless'
  const tap = (timestamp: number) => {
    if (session.current?.tap(timestamp) && settings.ripples) setRipple(r => r + 1)
  }
  useLayoutEffect(() => { zone.current?.focus({ preventScroll: true }) }, [])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target !== zone.current && e.target !== document.body) return
      if (e.code === 'Space' || e.code === 'Enter') e.preventDefault()
      if (!acceptsKey(e, settings.keys)) return
      e.preventDefault()
      tap(e.timeStamp)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [session, settings])
  const active = phase === 'guide' || phase === 'vanish' || phase === 'return' || phase === 'practice' ||
    phase === 'warmup' || phase === 'calibrate'
  const message = {
    opening: 'Starting audio…', count: 'Get ready', guide: 'Tap along', vanish: 'Keep tapping',
    quiet: 'Keep tapping', return: 'Welcome back!', practice: 'Keep tapping',
    warmup: 'Warm up', calibrate: 'Tap with each click', break: 'Stage cleared',
  }[phase]
  const limit = phase === 'warmup' ? calibration.warmup : phase === 'calibrate' ? calibration.count :
    phase === 'practice' ? length : GUIDE
  return <main className="playfield" data-phase={phase} style={{ '--beat': 60000 / bpm + 'ms' } as CSSProperties}>
    <header className="topbar">
      <Wordmark mini />
      <button aria-label="Exit round" aria-keyshortcuts="Escape" className="exit" data-no-tick onClick={() => session.current?.stop('exit')}>
        <X size={19} />Exit <kbd aria-hidden="true" data-label="Esc" />
      </button>
    </header>
    <button className="tap-zone" ref={zone} data-no-tick
      onPointerDown={e => {
        if (!acceptsPointer(e)) return
        e.preventDefault()
        zone.current?.focus({ preventScroll: true })
        tap(e.timeStamp)
      }}
      onContextMenu={e => e.preventDefault()}
      onClick={e => { if (e.detail === 0 && !e.nativeEvent.isTrusted) return
        // Assistive technology can send an activation without a pointer.
        if (e.detail === 0 && !('pointerType' in e.nativeEvent && e.nativeEvent.pointerType)) tap(e.timeStamp)
      }}>
      <span className="play-center">
        <span className="round-caption">
          {exercise ? 'Calibration' : endless ? `Endless · Stage ${stage}` : target.mode}
          <span>·</span>{bpm} BPM
        </span>
        <span className="orb-space">
          {active && <span className={'animated-orb ' + phase} key={phase + value}><Orb /></span>}
          {phase === 'count' && <b className="count" key={value}>{value}</b>}
          {phase === 'break' && <span className="next-stage"><b>{length}</b>silent beats next</span>}
          {(phase === 'quiet' || phase === 'vanish') && <span className="empty-ring" />}
          {ripple > 0 && <span className="input-ripple" key={'tap' + ripple} />}
        </span>
        <span className="cue-label">{message}</span>
        <span className={phase === 'vanish' ? 'guide-dots vanish' : 'guide-dots'}>
          {active && phase !== 'return' && (
            limit <= 16 ? Array.from({ length: limit }, (_, i) =>
              <i key={i} className={i < value ? 'on' : ''} />) : <span>{value} / {limit}</span>
          )}
        </span>
      </span>
      <span className="play-hint"><span>Tap anywhere</span><span className="desktop-keys"> or press <Keycaps keys={settings.keys} /></span></span>
    </button>
  </main>
}

const reasons: Record<StopReason, string> = {
  exit: 'The round stopped. This attempt won’t count.',
  focus: 'The game lost focus. This attempt won’t count.',
  audio: 'Audio was interrupted. This attempt won’t count.',
  blocked: 'Audio couldn’t start. Check your browser’s sound permissions and try again.',
}
export function Stopped({ reason, restart, quit, exercise }: {
  reason: StopReason; restart: () => void; quit: () => void; exercise: boolean
}) {
  const button = useRef<HTMLButtonElement>(null)
  useEffect(() => { button.current?.focus() }, [])
  return <main className="stopped flex flex-col items-center justify-center text-center">
    <Ghost />
    <h1>{exercise ? 'Calibration stopped' : reason === 'exit' ? 'Round stopped' : 'Round interrupted'}</h1>
    <p>{exercise && reason === 'exit' ? 'Your timing offset is unchanged.' : reasons[reason]}</p>
    <div className="flex gap-3 flex-wrap justify-center">
      <button className="secondary" onClick={quit}><LogOut />{exercise ? 'Back to settings' : 'Quit'}</button>
      <button ref={button} className="primary" data-no-tick onClick={restart}><RotateCcw />Restart</button>
    </div>
  </main>
}
