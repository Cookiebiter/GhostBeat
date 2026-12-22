import { useEffect, useState } from 'react'
import {
  AudioLines, CalendarDays, Check, ChevronDown, CircleHelp, Drum, Flame, Gamepad2, GraduationCap,
  Headphones, Infinity as Infinite, LockKeyhole, Menu, Minus, Play, Plus, Settings as Cog, Trophy,
  Volume2, VolumeX, CornerDownLeft, type LucideIcon,
} from 'lucide-react'
import { motion } from 'framer-motion'
import { difficulties, lengths, modes, number, tempo, type GameConfig, type Mode } from '../game/rules'
import { type Best, type Settings } from '../game/profile'
import { supportsAudio } from '../game/audio'
import { Dialog, Switch, type OpenPanel } from './Common'
import { Orb, Wordmark } from './Art'

const modeIcons: Record<Mode, LucideIcon> = { Standard: Gamepad2, Practice: GraduationCap, Endless: Infinite, Daily: CalendarDays }
const descriptions: Record<Mode, string> = {
  Standard: 'Choose a tempo and keep the beat in silence.',
  Practice: 'Try a visual guide in silence. No personal bests.',
  Endless: 'Start at 4, double up to 32. One miss ends the run.',
  Daily: 'Play the same challenge as everyone else today.',
}
type Selection = { config: GameConfig; select: (change: Partial<GameConfig>) => void }
export function Picker({ type, config, select, close }: Selection & {
  type: 'mode' | 'difficulty'; close: () => void
}) {
  return <Dialog title={type === 'mode' ? 'Choose a mode' : 'Choose difficulty'} close={close}>
    <div className="flex flex-col gap-2">
      {type === 'mode' ? modes.map(mode => {
        const Icon = modeIcons[mode]
        return <button key={mode} className="option" aria-pressed={mode === config.mode}
          onClick={() => { select({ mode }); close() }}>
          <Icon className="tint" /><span className="grow"><b>{mode}</b><small>{descriptions[mode]}</small></span>
          {mode === config.mode && <Check className="tint" />}
        </button>
      }) : difficulties.map((difficulty, index) =>
        <button key={difficulty} className="option" aria-pressed={difficulty === config.difficulty}
          onClick={() => { select({ difficulty }); close() }}>
          <span className="difficulty-bars" aria-hidden="true">
            {[1,2,3,4].map(i => <i key={i} style={{ height: 5 + i * 4, opacity: index >= i - 1 ? 1 : 0.18 }} />)}
          </span>
          <span className="grow"><b>{difficulty}</b><small>{lengths[difficulty]} silent beats</small></span>
          {config.difficulty === difficulty && <Check className="tint" />}
        </button>)}
    </div>
  </Dialog>
}

function TempoField({ value, set, locked }: { value: number; set: (bpm: number) => void; locked: boolean }) {
  const [draft, setDraft] = useState(String(value))
  useEffect(() => { setDraft(String(value)) }, [value])
  const commit = () => {
    const next = draft ? tempo(Number(draft)) : value
    setDraft(String(next))
    set(next)
  }
  return <div className="config-box tempo">
    <label htmlFor="tempo"><AudioLines />BPM</label>
    <div className="stepper">
      {!locked && <button aria-label="Decrease BPM" disabled={value === 60} onClick={() => set(value - 1)}><Minus /></button>}
      <input id="tempo" inputMode="numeric" role="spinbutton" aria-valuemin={60} aria-valuemax={240} aria-valuenow={value}
        disabled={locked} value={draft} onChange={e => {
          const raw = e.target.value.replace(/\D/g, '').slice(0, 3)
          setDraft(raw)
          if (+raw >= 60 && +raw <= 240) set(+raw)
        }}
        onFocus={e => e.target.select()} onBlur={commit}
        onKeyDown={e => {
          if (e.key === 'Enter') e.currentTarget.blur()
          if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
            e.preventDefault()
            set(tempo(value + (e.key === 'ArrowUp' ? 1 : -1)))
          }
        }} />
      {!locked && <button aria-label="Increase BPM" disabled={value === 240} onClick={() => set(value + 1)}><Plus /></button>}
      {locked && <LockKeyhole size={14} />}
    </div>
  </div>
}

export function Home({ config, select, open, best, settings, toggleMute, play, disabled }: Selection & {
  open: OpenPanel; best?: Best; settings: Settings; toggleMute: () => void; play: () => void; disabled: boolean
}) {
  const { mode, bpm, difficulty, day, practiceGuide } = config
  const endless = mode === 'Endless', practice = mode === 'Practice', daily = mode === 'Daily'
  const ModeIcon = modeIcons[mode]
  const silent = lengths[difficulty]
  useEffect(() => {
    if (disabled) return
    const start = (e: KeyboardEvent) => {
      if (e.key === 'Enter' && !e.repeat && e.target === document.body && !e.ctrlKey && !e.altKey && !e.metaKey) {
        e.preventDefault()
        play()
      }
    }
    window.addEventListener('keydown', start)
    return () => window.removeEventListener('keydown', start)
  }, [disabled, play])
  return <main className="home">
    <header className="topbar">
      <div className="personal" aria-live="polite">
        {practice ? <GraduationCap /> : <Trophy />}
        <span>{practice ? 'No records' : daily ? 'Daily best' : endless ? 'Best streak' : 'Personal best'}</span>
        {!practice && <b>{best ? endless ? best.streak + ' beats' : number(best.score) : '—'}</b>}
      </div>
      <nav className="flex items-center" aria-label="Game options">
        <button className="nav-help" aria-label="How to play" onClick={() => open('help')}><CircleHelp /><span>How to play</span></button>
        <span className="separator" />
        <button className="icon-btn" disabled={!supportsAudio}
          aria-label={!supportsAudio ? 'Audio unavailable' : settings.mute ? 'Unmute' : 'Mute'}
          title={!supportsAudio ? 'Web Audio unavailable' : settings.mute ? 'Unmute' : 'Mute'}
          data-no-tick onClick={toggleMute}>{settings.mute ? <VolumeX /> : <Volume2 />}</button>
        <button className="icon-btn" aria-label="Settings" title="Settings" onClick={() => open('settings')}><Cog /></button>
        <button className="icon-btn" aria-label="Menu" title="Menu" onClick={() => open('menu')}><Menu /></button>
      </nav>
    </header>
    <div className="home-center">
      <Orb isHome />
      <h1><Wordmark /></h1>
      <p className="tagline">When the beat disappears, can you keep it alive?</p>
      <div className="console">
        <div className="config-row">
          <button className="config-box mode" onClick={() => open('mode')} aria-haspopup="dialog">
            <span><ModeIcon />Mode</span>
            <b>{mode} <ChevronDown /></b>
          </button>
          <TempoField value={bpm} set={bpm => select({ bpm })} locked={daily} />
          <button className="config-box level" disabled={daily || endless} onClick={() => open('difficulty')} aria-haspopup="dialog">
            <span><Flame />{endless ? 'Length' : 'Difficulty'}</span>
            <b>{endless ? '4 → 32' : difficulty} {daily || endless ? <LockKeyhole /> : <ChevronDown />}</b>
          </button>
        </div>
        {practice && <div className="practice-toggle flex items-center justify-center gap-3">Show guide in silence
          <Switch label="Show guide in silence" value={practiceGuide} onChange={practiceGuide => select({ practiceGuide })} />
        </div>}
        {daily && <div className="practice-toggle flex items-center justify-center gap-2">
          <CalendarDays size={16} /><span>{day} UTC</span><span className="daily-note">· Same challenge worldwide</span>
        </div>}
        <motion.button className="primary play" whileTap={{ scale: 0.986 }} data-no-tick onClick={play} aria-keyshortcuts="Enter">
          <Play size={24} strokeWidth={2.5} fill="currentColor" />Play
          <kbd aria-hidden="true" data-label="Enter"><CornerDownLeft size={14} /></kbd>
        </motion.button>
        <p className="instructions">
          {settings.mute || !settings.beat ? <VolumeX /> : endless ? <Drum /> : <Headphones />}
          <span>{!supportsAudio && 'Visual only · '}{settings.mute || !settings.beat ? 'Watch' : 'Listen for'} 8 beats, then {endless
            ? 'tap 4 in silence. Don’t miss!'
            : `tap ${silent} more in silence.`}</span>
        </p>
      </div>
    </div>
  </main>
}
