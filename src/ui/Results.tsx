import { useEffect, useRef, useState } from 'react'
import { ChevronDown, Copy, Download, House, RotateCcw, Settings, Sparkles, Trophy, X } from 'lucide-react'
import { motion } from 'framer-motion'
import type { Report } from '../App'
import type { Attempt, Best } from '../game/profile'
import { grades, number, percent, takeaway, type Slot } from '../game/rules'
import { describe, ms, saveCard, textResult } from '../game/share'
import { Ghost, Wordmark } from './Art'

function describeSlot(slot: Slot, i: number) {
  return `Beat ${i + 1} · ${slot.grade} · ${slot.reason ?? ms(slot.error)}`
}
function Plot({ slots, start }: { slots: Slot[]; start: number }) {
  const [index, inspect] = useState(0)
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const x = (i: number) => 1000 * (i + 0.5) / slots.length
  const current = slots[index]
  return <div className="graph">
    <div className="plot-top">
      <div className="flex items-center gap-2"><h3>Tap timing</h3><span className="muted">ms</span></div>
      <span className={'reading ' + current.grade} aria-live="polite">{describeSlot(current, index + start)}</span>
    </div>
    <div className="plot-body">
      <div className="axis"><span>+100 <small>Late</small></span><span>0</span><span><small>Early</small>−100</span></div>
      <div className="scroller">
        <div className="plot" style={{ minWidth: slots.length * 36 }}>
          <svg viewBox="0 0 1000 200" preserveAspectRatio="none" aria-hidden="true">
            {[0, 50, 100, 150, 200].map(y => <line key={y} x1="0" y1={y} x2="1000" y2={y}
              className={y === 100 ? 'zero' : 'gridline'} vectorEffect="non-scaling-stroke" />)}
            {slots.map(({ error }, i) => {
              const previous = slots[i - 1]?.error
              if (previous == null || error == null) return null
              return <line key={i} className="trace" x1={x(i - 1)} x2={x(i)} y1={100 - previous}
                y2={100 - error} vectorEffect="non-scaling-stroke" />
            })}
          </svg>
          {slots.map((slot, i) =>
            <button key={i} className={'sample ' + slot.grade} ref={el => { refs.current[i] = el }}
              aria-pressed={i === index} tabIndex={i === index ? 0 : -1}
              onPointerMove={e => { if (e.pointerType === 'mouse') inspect(i) }} onClick={() => inspect(i)} onFocus={() => inspect(i)}
              onKeyDown={e => {
                const jumps: Record<string, number> = { ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: slots.length - 1 }
                if (e.key in jumps) {
                  e.preventDefault()
                  refs.current[jumps[e.key]]?.focus()
                }
              }}>
              <span className="sr-only">Beat </span>
              <span className="beat-num">{i + start + 1}</span>{' '}
              {slot.error === null ? <span className="miss-mark"><X size={16} />Miss</span> :
                <i className="point" style={{ top: (100 - slot.error) / 2 + '%' }} />}
              <span className="sr-only">{slot.reason ? ' · ' + slot.reason : ' ' + slot.grade + ' ' + ms(slot.error)}</span>
            </button>)}
        </div>
      </div>
    </div>
  </div>
}

function Chart({ attempt }: { attempt: Attempt }) {
  const [stage, setStage] = useState(attempt.stages.length - 1)
  const start = attempt.stages.slice(0, stage).reduce((sum, n) => sum + n, 0)
  return <div className="chart">
    {attempt.stages.length > 1 && <select value={stage} aria-label="Inspect stage" onChange={e => setStage(+e.target.value)}>
      {attempt.stages.map((_, i) => <option key={i} value={i}>Stage {i + 1}</option>)}
    </select>}
    <Plot key={stage} slots={attempt.slots.slice(start, start + attempt.stages[stage])} start={start} />
  </div>
}

function Share({ report }: { report: Report }) {
  const [status, setStatus] = useState('')
  const [fallback, setFallback] = useState(false)
  const text = textResult(report.attempt, report.stats)
  const manual = useRef<HTMLTextAreaElement>(null)
  useEffect(() => { if (fallback) manual.current?.select() }, [fallback])
  return <div className="share">
    <div className="flex flex-wrap items-center gap-4 justify-center">
      <button className="text-btn" onClick={async () => {
        try {
          await navigator.clipboard.writeText(text)
          setStatus('Result copied')
          setFallback(false)
        } catch {
          setStatus('Copy the selected text below.')
          setFallback(true)
        }
      }}><Copy />Copy result</button>
      <button className="text-btn" onClick={async () => {
        try { await saveCard(report.attempt, report.stats); setStatus('Scorecard ready') }
        catch { setStatus('Couldn’t save an image. Try copying your result.') }
      }}><Download />Save PNG</button>
    </div>
    {status && <small role="status">{status}</small>}
    {fallback && <textarea ref={manual} readOnly rows={5} aria-label="Text result" value={text} />}
  </div>
}

export function Results({ report, best, retry, home, settings, difficulty }: {
  report: Report; best?: Best; retry: () => void; home: () => void; settings: () => void; difficulty: () => void
}) {
  const { stats: s, attempt, personalBest, rewards } = report
  const endless = attempt.config.mode === 'Endless'
  const practice = attempt.config.mode === 'Practice'
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => { heading.current?.focus({ preventScroll: true }) }, [])
  return <main className="results">
    <header className="topbar">
      <button className="flex items-center gap-2" onClick={home} aria-label="GhostBeat home"><Ghost className="tiny" /><Wordmark mini /></button>
      <button className="icon-btn" onClick={settings} aria-label="Settings" title="Settings"><Settings /></button>
    </header>
    <motion.div className="report" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2 }}>
      <div className="report-title">
        <h1 ref={heading} tabIndex={-1}>{endless ? 'Run complete' : 'Round complete'}</h1><p>{describe(attempt)}</p>
      </div>
      <div className="card">
        <div className="summary-line">
          <div className="score-block">
            <b className="rank" aria-label={'Rank ' + s.rank}>{s.rank}</b>
            <div><strong>{percent(s.accuracy)}</strong><small>Accuracy</small></div>
          </div>
          <div className="score-stats">
            <div><small>Score</small><b>{number(s.score)} <span>/ 100,000</span></b></div>
            <div><small>{endless ? 'Streak' : 'Max combo'}</small><b>{number(s.longest)}{endless ? ' beats' : '×'}</b></div>
            <div><small>{practice ? 'Unranked' : personalBest && best ? 'New best' : 'Personal best'}</small>
              <b className="best">{!practice && <Trophy size={16} />}{practice ? 'Practice' :
                !best ? '—' : endless ? best.streak + ' beats' : number(best.score)}</b>
            </div>
          </div>
        </div>
        <div className="grades">
          {grades.map(grade => <div className={grade} key={grade}><span>{grade}</span><b>{s.counts[grade]}</b></div>)}
        </div>
      </div>
      <div className="card insight">
        <p className="takeaway"><Sparkles />{takeaway(s)}</p>
        <div className="measurements">
          <div><small>Offset</small><b>{ms(s.offset)}</b></div>
          <div><small>Tempo drift</small><b>{s.slope == null ? '—' : ms(s.slope) + '/beat'}</b></div>
          <div><small>Mean abs. error</small><b>{ms(s.mae, false)}</b></div>
          <div><small>Early / Late</small><b>{s.early} / {s.late}</b></div>
        </div>
        <Chart attempt={attempt} />
      </div>
      {rewards.length > 0 && <p className="rewards"><Trophy size={16} />Unlocked · {rewards.join(' · ')}</p>}
      <div className="result-actions">
        <button className="secondary" onClick={home}><House />Home</button>
        <button className="secondary" onClick={difficulty}>Change difficulty<ChevronDown /></button>
        <button className="primary" data-no-tick onClick={retry}><RotateCcw />Retry</button>
      </div>
      <Share report={report} />
    </motion.div>
  </main>
}
