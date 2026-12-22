import { useState } from 'react'
import {
  Award, ChartNoAxesCombined, Check, ChevronRight, Ear, Fingerprint, Headphones, History,
  LockKeyhole, Medal, Palette, Rocket, Sparkles, Trophy, VolumeX,
} from 'lucide-react'
import { type Library, type Settings } from '../game/profile'
import { grades, lengths, modes, number, percent, points, type Mode } from '../game/rules'
import { Dialog, Keycaps, type OpenPanel, type Panel } from './Common'
import { ThemeChoices } from './Settings'

export function Extras({ panel, open, settings, library, change }: {
  panel: Exclude<Panel, 'settings' | 'mode' | 'difficulty'>; open: OpenPanel
  settings: Settings; library: Library; change: (values: Partial<Settings>) => void
}) {
  const [mode, filter] = useState<Mode | 'All'>('All')
  const close = () => open(null)
  const back = () => open('menu')
  const { progress } = library
  const steps = [
    [Headphones, 'Listen for eight beats', 'Tap along as the ghost pulses. These first beats are a free warm-up.'],
    [VolumeX, 'Keep the tempo', 'When the ghost vanishes, tap once for each silent beat. Skipped beats and double taps count as misses.'],
    [ChartNoAxesCombined, 'Check your timing', 'The brighter return click ends the round. See whether you tapped early or late and how your tempo changed.'],
  ] as const
  if (panel === 'help') return <Dialog title="How to play" close={close}>
    <div className="flex flex-col gap-5">
      {steps.map(([Icon, text, hint], i) => <div key={text} className="explainer">
        <Icon /><div><b>{i + 1}. {text}</b><small>{hint}</small></div>
      </div>)}
      <div className="notice">
        <div className="flex flex-wrap items-center gap-2"><Keycaps keys={settings.keys} /><span>or tap the play area.</span></div>
        <small>Exit or Esc stops a round. Try Practice for a visual guide, or calibrate in Settings → Timing.</small>
      </div>
      <details>
        <summary>Scoring and ranks</summary>
        <table>
          <thead><tr><th>Grade</th><th>Distance</th><th>Points</th></tr></thead>
          <tbody>{grades.map((g, i) => <tr key={g}><td>{g}</td>
            <td>{['≤20 ms', '≤40 ms', '≤70 ms', '≤100 ms', 'Over 100 ms'][i]}</td><td>{points[g]}</td></tr>)}</tbody>
        </table>
        <small>Accuracy averages the points across the silent beats. A miss breaks your combo. S+ starts at 98%, S at 95%, A at 90%, B at 80%, C at 70% and D at 60%. Lower scores earn F.</small>
      </details>
    </div>
  </Dialog>
  if (panel === 'menu') return <Dialog title="Menu" close={close}>
    <div className="flex flex-col gap-2">
      {([
        ['history', 'History', History, 'Revisit recent rounds'],
        ['themes', 'Themes', Palette, 'Change your colors'],
        ['achievements', 'Achievements', Medal, 'See your progress and rewards'],
      ] as const).map(([id, name, Icon, hint]) => <button className="option" key={id} onClick={() => open(id)}>
        <Icon className="tint" /><span className="grow"><b>{name}</b><small>{hint}</small></span><ChevronRight />
      </button>)}
    </div>
  </Dialog>
  if (panel === 'themes') return <Dialog title="Themes" close={close} back={back}>
    <ThemeChoices settings={settings} change={change} progress={progress} showLocked />
  </Dialog>
  if (panel === 'achievements') {
    const challenges = [
      [Ear, 'First echo', progress.rounds > 0, 'Finish a round', 'Sunset theme'],
      [Trophy, 'In the pocket', progress.topAccuracy >= 95, 'Earn an S or S+', 'Aurora theme'],
      [Rocket, 'Long silence', progress.hard, 'Complete Hard', 'Supernova theme'],
      [Sparkles, progress.perfect ? 'Perfect apparition' : 'Secret achievement', progress.perfect,
        progress.perfect ? 'Every beat was Perfect' : 'Still hidden', ''],
    ] as const
    return <Dialog title="Achievements" close={close} back={back}
      badge={<span className="tint">{challenges.filter(([, , done]) => done).length} / 4</span>}>
      <p className="muted mb-4">{number(progress.rounds)} rounds finished · Top accuracy {progress.rounds ? percent(progress.topAccuracy) : '—'}</p>
      <div className="flex flex-col gap-2">
        {challenges.map(([Icon, name, done, hint, reward]) =>
          <div key={name} className="option achievement">
            {done ? <Icon className="tint" /> : reward ? <Award /> : <Fingerprint />}
            <span className="grow"><b>{name}</b><small>{hint}{reward && ' · ' + reward}</small></span>
            {done ? <Check className="tint" aria-label="Unlocked" /> : <LockKeyhole aria-label="Locked" />}
          </div>
        )}
      </div>
    </Dialog>
  }
  const entries = library.history.filter(entry => mode === 'All' || entry.config.mode === mode)
  return <Dialog title="History" close={close} back={back} wide>
    <div className="flex items-center justify-between gap-2 mb-4">
      <small>Last 100 rounds on this device</small>
      <select aria-label="Filter by mode" className="history-filter" value={mode} onChange={e => filter(e.target.value as Mode | 'All')}>
        {['All', ...modes].map(m => <option key={m} value={m}>{m === 'All' ? 'All modes' : m}</option>)}
      </select>
    </div>
    {!entries.length && <p className="empty-history"><History />No rounds here yet</p>}
    {entries.map(({ config: c, completedAt, rank, score, accuracy, streak }, i) =>
      <div key={completedAt + i} className="history-entry flex items-center gap-3">
        <b className="rank-tiny">{rank}</b>
        <span className="grow"><b>{c.mode} · {c.bpm} BPM</b>
          <small>{c.mode === 'Endless' ? '4 → 32' : c.difficulty + ' · ' + lengths[c.difficulty] + ' beats'}</small>
          <small>{c.day ? c.day + ' UTC' : new Date(completedAt).toLocaleString(undefined, { dateStyle: 'short', timeStyle: 'short' })}</small>
        </span>
        <span className="text-right"><b>{c.mode === 'Endless' ? streak + ' beats' : number(score)}</b><small>{percent(accuracy)}</small></span>
      </div>)}
  </Dialog>
}
