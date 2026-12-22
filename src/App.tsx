import { useEffect, useRef, useState } from 'react'
import { MotionConfig } from 'framer-motion'
import { audio, supportsAudio } from './game/audio'
import {
  type Attempt, type Settings, getBest, loadLibrary, loadSelection, loadSettings,
  persist, saveAttempt, storage,
} from './game/profile'
import { activeConfig, summarize, utcDay, type Estimate, type GameConfig, type Stats } from './game/rules'
import { Session, type Destination, type Frame, type StopReason } from './game/session'
import { Stars } from './ui/Art'
import { type Panel } from './ui/Common'
import { Extras } from './ui/Extras'
import { Home, Picker } from './ui/Home'
import { PlaySurface, Stopped } from './ui/Play'
import { SettingsDialog, type Section } from './ui/Settings'
import { Results } from './ui/Results'

export type Report = { attempt: Attempt; stats: Stats; personalBest: boolean; rewards: string[] }
const initialFrame: Frame = { phase: 'opening', value: 0, stage: 1, length: 0 }
export function App() {
  const [library, setLibrary] = useState(loadLibrary)
  const [preferences, setSettings] = useState(() => loadSettings(library.progress))
  const settings = supportsAudio ? preferences : { ...preferences, mute: true }
  const [selection, setSelection] = useState(loadSelection)
  const [day, setDay] = useState(utcDay)
  const [panel, setPanel] = useState<Panel | null>(null)
  const [section, setSection] = useState<Section>('Audio')
  const [estimate, setEstimate] = useState<Estimate | null>(null)
  const [target, setTarget] = useState<Destination | null>(null)
  const [frame, setFrame] = useState(initialFrame)
  const [interruption, setInterruption] = useState<StopReason | null>(null)
  const [report, setReport] = useState<Report | null>(null)
  const [memoryOnly, setMemoryOnly] = useState(false)
  const session = useRef<Session | null>(null)
  const config = activeConfig(selection, day)
  const update = (change: Partial<Settings>) => setSettings(s => ({ ...s, ...change }))
  const select = (change: Partial<GameConfig>) => setSelection(c => ({ ...c, ...change }))

  useEffect(() => {
    if (!persist(storage.settings, preferences)) setMemoryOnly(true)
  }, [preferences])
  useEffect(() => {
    if (!persist(storage.selection, selection)) setMemoryOnly(true)
  }, [selection])
  useEffect(() => {
    if (!persist(storage.library, library)) setMemoryOnly(true)
  }, [library])
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    const refresh = () => {
      clearTimeout(timer)
      const now = new Date()
      setDay(utcDay(now))
      const midnight = new Date(now)
      midnight.setUTCHours(24, 0, 0, 0)
      timer = setTimeout(refresh, midnight.getTime() - now.getTime() + 10)
    }
    refresh()
    window.addEventListener('focus', refresh)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('focus', refresh)
      session.current?.dispose()
      audio.silence()
    }
  }, [])
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [report, target, interruption])

  const open = (p: Panel | null) => {
    if (p === 'settings') { setSection('Audio'); setEstimate(null) }
    setPanel(p)
  }
  function home() {
    setDay(utcDay())
    setReport(null)
    setTarget(null)
    setInterruption(null)
    setPanel(null)
  }
  function backToTiming(result: Estimate | null) {
    setEstimate(result)
    setTarget(null)
    setInterruption(null)
    setSection('Timing')
    setPanel('settings')
  }
  function start(next: Destination) {
    session.current?.dispose()
    setInterruption(null)
    setPanel(null)
    setTarget(next)
    setFrame(initialFrame)
    const engine = new Session(audio, next, settings, {
      frame: setFrame,
      interrupted: setInterruption,
      complete: attempt => {
        const stats = summarize(attempt.slots)
        const { next, personalBest, rewards } = saveAttempt(library, attempt, stats)
        setLibrary(next)
        setReport({ attempt, stats, personalBest, rewards })
        setTarget(null)
      },
      estimate: backToTiming,
    })
    session.current = engine
    void engine.start()
  }

  return <MotionConfig reducedMotion={settings.reduced ? 'always' : 'never'}>
    <div className={`app${settings.reduced ? ' reduced' : ''}${settings.contrast ? ' contrast' : ''}`}
      data-theme={settings.theme} onClickCapture={e => {
        if (target || !(e.target instanceof Element)) return
        const button = e.target.closest('button')
        if (button && !button.hasAttribute('data-no-tick')) void audio.preview('ui', settings)
      }}>
      {settings.particles && <Stars />}
      {memoryOnly && !target && <p className="memory-alert" role="status">Storage unavailable. Changes may only last this session.</p>}
      {target && (interruption
        ? <Stopped reason={interruption} restart={() => start(target)} exercise={target === 'calibration'}
            quit={() => target === 'calibration' ? backToTiming(null) : home()} />
        : <PlaySurface target={target} frame={frame} settings={settings} session={session} />)}
      {!target && (report
        ? <Results report={report} best={getBest(library, report.attempt.config)}
            retry={() => start(report.attempt.config)} home={home} settings={() => open('settings')}
            difficulty={() => {
              home()
              if (report.attempt.config.mode === 'Daily' || report.attempt.config.mode === 'Endless') select({ mode: 'Standard' })
              setPanel('difficulty')
            }} />
        : <Home config={config} select={select} best={getBest(library, config)} open={open}
            settings={settings} toggleMute={() => { audio.silence(); update({ mute: !settings.mute }) }}
            play={() => start(activeConfig(selection))} disabled={!!panel} />)}
      {panel === 'settings' && <SettingsDialog settings={settings} change={update} progress={library.progress}
        clear={() => setLibrary(l => ({ ...l, history: [], bests: {} }))} close={() => open(null)}
        initial={section} calibrate={() => start('calibration')} estimate={estimate} clearEstimate={() => setEstimate(null)} />}
      {(panel === 'mode' || panel === 'difficulty') && <Picker type={panel} config={config} select={select} close={() => open(null)} />}
      {panel && panel !== 'settings' && panel !== 'mode' && panel !== 'difficulty' &&
        <Extras key={panel} panel={panel} open={open} settings={settings} library={library} change={update} />}
    </div>
  </MotionConfig>
}
