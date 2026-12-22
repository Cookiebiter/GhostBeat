import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  Check, Database, Keyboard, LockKeyhole, Maximize, Minus, Monitor, Play, Plus, RotateCcw,
  ScanLine, Timer, Trash2, Volume2, type LucideIcon,
} from 'lucide-react'
import {
  type Settings, type Progress, canBind, defaultKeys, defaults, keyName, themes, unlocked, voices,
} from '../game/profile'
import { clamp, signed, type Estimate } from '../game/rules'
import { audio, supportsAudio } from '../game/audio'
import { acceptsKey, acceptsPointer } from '../game/session'
import { Dialog, Switch } from './Common'

type Change = (values: Partial<Settings>) => void
type Props = { settings: Settings; change: Change }
const sections = ['Audio', 'Timing', 'Controls', 'Display', 'Data'] as const
export type Section = typeof sections[number]
const icons: Record<Section, LucideIcon> = { Audio: Volume2, Timing: Timer, Controls: Keyboard, Display: Monitor, Data: Database }

function Row({ title, hint, children, stack = false }: { title: string; hint: string; children: ReactNode; stack?: boolean }) {
  return <div className={'setting-row' + (stack ? ' stacked' : '')}>
    <div><b>{title}</b><small>{hint}</small></div>{children}
  </div>
}

function Slider({ label, value, min = 0, max = 100, set }: {
  label: string; value: number; min?: number; max?: number; set: (value: number) => void
}) {
  const unit = min < 0 ? ' ms' : '%'
  const percentage = (value - min) / (max - min) * 100
  return <div className="slider-line">
    <div className="range-track">
      <input aria-label={label} type="range" min={min} max={max} step={1} value={value}
        style={{ background: `linear-gradient(to right,var(--primary) ${percentage}%,var(--border) ${percentage}%)` }}
        onChange={e => set(+e.target.value)} aria-valuetext={value + unit} />
      {min < 0 && <div className="range-labels flex justify-between"><span>−200 ms</span><span>+200 ms</span></div>}
    </div>
    {min < 0 ? <div className="offset-stepper">
      <button disabled={value === min} aria-label="Decrease offset by 1 ms" onClick={() => set(value - 1)}><Minus size={15} /></button>
      <output>{signed(value)} ms</output>
      <button disabled={value === max} aria-label="Increase offset by 1 ms" onClick={() => set(value + 1)}><Plus size={15} /></button>
    </div> : <output>{value}{unit}</output>}
  </div>
}

function AudioSettings({ settings: s, change }: Props) {
  const [error, setError] = useState(false)
  if (!supportsAudio) return <div className="notice mt-4">
    <b>Visual only</b><p>This browser doesn’t provide Web Audio. Follow the eight pulses to play, or open the game in a browser with Web Audio for sound and calibration.</p>
  </div>
  return <>
    <Row title="Master mute" hint="Silence the game and menus. Your volumes stay saved.">
      <Switch label="Master mute" value={s.mute} onChange={mute => { audio.silence(); change({ mute }) }} />
    </Row>
    <Row title="Beat volume" hint="The visual guide still works at zero.">
      <Slider label="Beat volume" value={s.beat} set={beat => change({ beat })} />
    </Row>
    <Row title="Interface volume" hint="Button sounds outside a round.">
      <Slider label="Interface volume" value={s.ui} set={ui => change({ ui })} />
    </Row>
    <Row title="Click sound" hint="Choose the sound of your eight guided beats." stack>
      <div className="flex items-center gap-3">
        <select aria-label="Click sound" value={s.voice} onChange={e => change({ voice: e.target.value as Settings['voice'] })}>
          {voices.map(voice => <option key={voice}>{voice}</option>)}
        </select>
        <button data-no-tick className="secondary" disabled={s.mute || s.beat === 0} onClick={async () => {
          setError(!(await audio.preview('guide', s)))
        }}><Play />Preview</button>
      </div>
      {(s.mute || !s.beat) && <small>Enable beat audio to preview.</small>}
      {error && <small role="alert">Audio couldn’t start. Check your browser’s audio permissions.</small>}
    </Row>
  </>
}

function Timing({ settings: s, change, estimate, calibrate, clearEstimate }: Props & {
  estimate: Estimate | null; calibrate: () => void; clearEstimate: () => void
}) {
  const suggested = estimate?.median
  const [value, set] = useState(suggested != null ? clamp(suggested, -200, 200) : s.offset)
  return <>
    <Row title="Timing offset" hint="A positive offset subtracts lateness from every tap. Use a negative value if you tap early." stack>
      <Slider label="Timing offset" value={value} min={-200} max={200} set={set} />
      <div className="flex gap-2 flex-wrap items-center">
        <span className="muted grow">Active <b>{signed(s.offset)} ms</b></span>
        <button className="secondary compact" onClick={() => { change({ offset: 0 }); set(0); clearEstimate() }}>Reset to zero</button>
        <button className="primary compact" onClick={() => { change({ offset: value }); clearEstimate() }}
          disabled={s.offset === value && suggested == null}><Check />Apply</button>
      </div>
    </Row>
    <Row title="Calibrate" hint="Warm up for 4 clicks, then tap once on each of 16 clicks at 100 BPM. The test ignores your current offset." stack>
      {estimate && <div className="notice" role="status">
        <b>{suggested == null ? 'Try again' : `Suggested offset  ${signed(suggested)} ms`}</b>
        <p>{estimate.count} of 16 valid taps. {suggested == null ? 'At least 12 are needed.' :
          Math.abs(suggested) > 200 ? 'Outside the ±200 ms range. Retest or apply the closest value.' : 'Review the offset above and choose Apply to save.'}</p>
      </div>}
      <button className="secondary" data-no-tick disabled={s.mute || !s.beat} onClick={calibrate}>
        <ScanLine />{estimate ? 'Retest' : 'Start calibration'}
      </button>
      {(s.mute || !s.beat) && <small>Turn up beat audio in Audio to calibrate.</small>}
      <small>The estimate includes your own timing. Retest after changing audio devices.</small>
    </Row>
  </>
}

function Controls({ settings: s, change }: Props) {
  const [binding, setBinding] = useState<number | null>(null)
  const [notice, setNotice] = useState('')
  const [test, setTest] = useState({ taps: 0, label: '' })
  const button = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (binding === null) return
    const rebind = (e: KeyboardEvent) => {
      if (e.key === 'Tab') { setBinding(null); setNotice(''); return }
      e.preventDefault()
      e.stopPropagation()
      if (e.repeat) return
      if (e.key === 'Escape') { setBinding(null); setNotice(''); return }
      if (!canBind(e.code) || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) {
        setNotice('Choose a letter, digit, arrow, punctuation key or Space.')
        return
      }
      if (s.keys.some((key, i) => key === e.code && i !== binding)) {
        setNotice(keyName(e.code) + ' is already assigned. Press another key.')
        return
      }
      change({ keys: s.keys.map((key, i) => i === binding ? e.code : key) })
      setNotice('Saved ' + keyName(e.code) + ' for key ' + (binding + 1) + '.')
      setBinding(null)
    }
    window.addEventListener('keydown', rebind, true)
    return () => window.removeEventListener('keydown', rebind, true)
  }, [binding, s.keys, change])
  function hit(label: string) {
    setTest(old => ({ taps: old.taps + 1, label }))
    void audio.preview('ui', s)
  }
  return <>
    <Row title="Tap keys" hint="Select a key, then press its replacement. Escape cancels." stack>
      <div className="binding-row flex gap-2 flex-wrap">
        {s.keys.map((key, i) => <button className="secondary" key={i} aria-pressed={binding === i}
          aria-label={`Rebind key ${i + 1}, ${keyName(key)}`} onClick={() => {
            setBinding(i === binding ? null : i)
            setNotice(i === binding ? '' : 'Press a new key…')
          }}>{binding === i ? '…' : keyName(key)}</button>)}
        <button className="text-btn" onClick={() => {
          setBinding(null); setNotice('Default keys restored.'); change({ keys: [...defaultKeys] })
        }}>Restore defaults</button>
      </div>
      {notice && <small role="status" className="tint">{notice}</small>}
    </Row>
    <Row title="Test pad" hint="Focus or tap here, then try a bound key, primary click or touch. Held keys only count once." stack>
      <button ref={button} className="testpad" data-no-tick onPointerDown={e => {
        if (acceptsPointer(e)) { e.preventDefault(); setBinding(null); button.current?.focus(); hit(e.pointerType === 'touch' ? 'Touch' : 'Pointer') }
      }} onKeyDown={e => {
        if (e.code === 'Space') e.preventDefault()
        if (acceptsKey(e.nativeEvent, s.keys)) { e.preventDefault(); hit(keyName(e.code)) }
      }}>
        <span key={test.taps}>{test.taps ? `${test.label} · ${test.taps} ${test.taps === 1 ? 'tap' : 'taps'}` : 'Tap to test'}</span>
      </button>
    </Row>
  </>
}

export function ThemeChoices({ settings: s, change, progress, showLocked = false }: Props & { progress: Progress; showLocked?: boolean }) {
  return <div className="theme-grid">
    {themes.map(theme => {
      const locked = !unlocked(theme.id, progress)
      if (locked && !showLocked) return null
      return <button className="option theme" key={theme.id} aria-pressed={s.theme === theme.id}
        disabled={locked} onClick={() => change({ theme: theme.id })}>
        <span className="swatch" style={{ background: `linear-gradient(120deg,${theme.hue},${theme.accent})` }} />
        <span className="grow"><b>{theme.name}</b>
          {showLocked && <small>{locked ? theme.requirement : s.theme === theme.id ? 'Active' : 'Unlocked'}</small>}
        </span>
        {locked ? <LockKeyhole /> : s.theme === theme.id && <Check className="tint" />}
      </button>
    })}
  </div>
}

function Display({ settings: s, change, progress }: Props & { progress: Progress }) {
  const [full, setFull] = useState(!!document.fullscreenElement)
  const [err, setErr] = useState(false)
  useEffect(() => {
    const update = () => setFull(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', update)
    return () => document.removeEventListener('fullscreenchange', update)
  }, [])
  return <>
    {([
      ['reduced', 'Reduced motion', 'Keep the guide, cut decorative movement.'],
      ['contrast', 'High contrast', 'Brighten text and control outlines.'],
      ['ripples', 'Input ripples', 'Show a brief ring for each of your taps.'],
      ['particles', 'Background particles', 'Scatter stars across the background.'],
    ] as const).map(([id, title, hint]) =>
      <Row key={id} title={title} hint={hint}><Switch label={title} value={s[id]} onChange={value => change({ [id]: value })} /></Row>
    )}
    {document.fullscreenEnabled && <Row title="Fullscreen" hint={err ? 'Fullscreen unavailable in this window.' : 'Use the whole screen for play.'}>
      <button className="secondary compact" onClick={async () => {
        try {
          if (document.fullscreenElement) await document.exitFullscreen()
          else await document.documentElement.requestFullscreen()
          setErr(false)
        } catch { setErr(true) }
      }}><Maximize />{full ? 'Exit' : 'Enter'}</button>
    </Row>}
    <Row title="Theme" hint="Find more colors in Menu → Themes." stack>
      <ThemeChoices settings={s} change={change} progress={progress} />
    </Row>
  </>
}

function Data({ change, clear }: { change: Change; clear: () => void }) {
  const [confirm, ask] = useState<'settings' | 'history' | null>(null)
  const [done, setDone] = useState('')
  return <>
    <Row title="Reset settings" hint="Restore audio, offset, controls and display defaults. Keep your scores and unlocks." stack>
      <button className="secondary" onClick={() => { ask('settings'); setDone('') }}><RotateCcw />Reset settings</button>
    </Row>
    <Row title="Clear history and personal bests" hint="Erase saved rounds and records on this device. Keep settings, achievements and unlocked themes." stack>
      <button className="secondary danger" onClick={() => { ask('history'); setDone('') }}><Trash2 />Clear history and personal bests</button>
    </Row>
    {confirm && <div className="notice" role="alert">
      <b>{confirm === 'history' ? 'Erase scores permanently?' : 'Restore default settings?'}</b>
      <p>{confirm === 'history' ? 'All history and personal bests, including Daily records and Endless streaks, will be deleted. This cannot be undone.' :
        'Your preferences, key bindings and timing offset will reset. Scores stay saved.'}</p>
      <div className="flex gap-2 mt-4">
        <button className="secondary compact" onClick={() => ask(null)}>Cancel</button>
        <button className="primary compact" onClick={() => {
          if (confirm === 'history') clear()
          else change(defaults())
          setDone(confirm === 'history' ? 'History and personal bests cleared.' : 'Settings restored.')
          ask(null)
        }}>{confirm === 'history' ? 'Erase scores' : 'Restore settings'}</button>
      </div>
    </div>}
    {done && <p role="status" className="tint">{done}</p>}
  </>
}
export function SettingsDialog({ settings, change, progress, clear, close, initial, calibrate, estimate, clearEstimate }: Props & {
  progress: Progress; clear: () => void; close: () => void; initial: Section; calibrate: () => void
  estimate: Estimate | null; clearEstimate: () => void
}) {
  const [section, select] = useState<Section>(initial)
  const props = { settings, change }
  return <Dialog wide title="Settings" close={close}>
    <nav className="sections" aria-label="Settings sections">
      {sections.map(tab => {
        const Icon = icons[tab]
        return <button key={tab} aria-pressed={tab === section} onClick={() => select(tab)}><Icon />{tab}</button>
      })}
    </nav>
    {section === 'Audio' && <AudioSettings {...props} />}
    {section === 'Timing' && <Timing {...props} calibrate={calibrate} estimate={estimate} clearEstimate={clearEstimate} />}
    {section === 'Controls' && <Controls {...props} />}
    {section === 'Display' && <Display {...props} progress={progress} />}
    {section === 'Data' && <Data change={change} clear={clear} />}
    <small className="settings-note">Changes apply to your next round and save on this device.</small>
  </Dialog>
}
