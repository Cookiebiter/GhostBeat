import { memo } from 'react'

const heroSrc = import.meta.env.BASE_URL + 'ghost.svg'
export function Ghost({ className = '' }: { className?: string }) {
  return <img className={'ghost ' + className} src={heroSrc} draggable="false" alt="" />
}
export function Wordmark({ mini = false }: { mini?: boolean }) {
  return <span className={mini ? 'wordmark mini' : 'wordmark'}>Ghost<span>Beat</span></span>
}

function Spark({ size, x, y, color }: { size: number; x: number; y: number; color: string }) {
  return <svg className="spark" style={{ width: size, top: y + '%', left: x + '%', color }} viewBox="0 0 20 24">
    <path fill="currentColor" d="M9.4 1q.6-2 1.2 0C12 9 12 9 19 11.4q2 .6 0 1.2C12 15 12 15 10.6 23q-.6 2-1.2 0C8 15 8 15 1 12.6q-2-.6 0-1.2C8 9 8 9 9.4 1Z"/>
  </svg>
}

export const Stars = memo(function Stars() {
  let seed = 29
  const random = () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  return <div className="stars" aria-hidden="true">
    {Array.from({ length: 110 }, (_, i) => {
      const x = random() * 100
      const y = random() * 100
      const color = i % 4 === 0 ? 'var(--ice)' : i % 4 === 1 ? 'white' : 'var(--light)'
      return <i key={i} style={{ left: x + '%', top: y + '%', color, width: random() * 2.1 + 1,
        opacity: (0.2 + random() * 0.54) * (y > 58 ? 0.52 : 1) }} />
    })}
  </div>
})

function Wave({ right }: { right: boolean }) {
  const peak = (x: number, center: number, width: number) => Math.exp(-(((x - center) / width) ** 2))
  return <svg className={'wave ' + (right ? 'right' : 'left')} viewBox="0 0 650 240" preserveAspectRatio="none">
    {Array.from({ length: 105 }, (_, i) => {
      const x = i * 6.3
      const s = right ? 161 : 0
      const t = i + s
      const envelope = 8 + 33 * peak(i, 34, 7) + 89 * peak(i, 52, 5.3) + 27 * peak(i, 62, 7.5)
        + 62 * peak(i, 74, 4) + 34 * peak(i, 84, 3.3) + 17 * peak(i, 94, 8) + 16 * peak(i, 20, 4)
      const h = 2.1 + envelope * (0.12 + 0.88 * Math.abs(Math.sin(t * 5.7) * 0.53 + Math.sin(t * 0.84) * 0.56))
      return <path key={i} d={`M${x} ${120 - h}v${2 * h}`} stroke="currentColor"
        strokeWidth="3" strokeLinecap="round" opacity={0.36 + 0.6 * Math.min(1, h / 62)} />
    })}
  </svg>
}

export const Orb = memo(function Orb({ isHome = false }: { isHome?: boolean }) {
  return <div className={isHome ? 'orb hero' : 'orb'} aria-hidden="true">
    {isHome && <><Wave right={false} /><Wave right /></>}
    <div className="halo" />
    <div className="ticks" />
    <div className="ring" />
    <div className="ring shine" />
    <div className="orbit" />
    <Ghost />
    {isHome && <>
      <Spark x={1} y={15} size={17} color="var(--light)" />
      <Spark x={13} y={4} size={7} color="var(--light)" />
      <Spark x={94} y={19} size={10} color="var(--ice)" />
      <Spark x={102} y={72} size={19} color="var(--ice)" />
      <Spark x={94} y={82} size={8} color="var(--ice)" />
      <Spark x={-12} y={74} size={10} color="var(--light)" />
    </>}
  </div>
})
