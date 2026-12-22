import { type Attempt } from './profile'
import { type Stats, grades, number, percent, signed, takeaway } from './rules'

export function describe(attempt: Attempt) {
  const { config: c, stages } = attempt
  const fields = [c.mode, c.bpm + ' BPM', c.mode === 'Endless' ? `Stage ${stages.length}` : c.difficulty]
  if (c.day) fields.push(c.day + ' UTC')
  if (c.mode === 'Practice' && c.practiceGuide) fields.push('Guide on')
  return fields.join(' · ')
}

export const ms = (value: number | null, withSign = true) =>
  value === null ? '—' : (withSign ? signed(value) : Number(value.toFixed(1))) + ' ms'

export function textResult(attempt: Attempt, stats: Stats) {
  return [
    'GhostBeat · ' + describe(attempt),
    `${stats.rank} · ${percent(stats.accuracy)} · ${number(stats.score)}/100,000 · ${number(stats.longest)} ${attempt.config.mode === 'Endless' ? 'beat streak' : 'max combo'}`,
    grades.map(g => g + ' ' + stats.counts[g]).join(' · '),
    `${stats.early} early · ${stats.late} late · Mean absolute error ${ms(stats.mae, false)}`,
    `Offset ${ms(stats.offset)} · Drift ${stats.slope === null ? '—' : ms(stats.slope) + '/beat'}`,
    takeaway(stats),
  ].join('\n')
}

export async function saveCard(attempt: Attempt, stats: Stats) {
  const canvas = document.createElement('canvas')
  canvas.width = 1600
  canvas.height = 1280
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Canvas unavailable')
  const c = context
  c.scale(2, 2)
  const ghost = new Image()
  ghost.src = import.meta.env.BASE_URL + 'ghost.svg'
  await Promise.all([ghost.decode(), document.fonts.ready])
  const bg = c.createRadialGradient(90, 35, 4, 210, 370, 650)
  bg.addColorStop(0, '#2c1749')
  bg.addColorStop(0.65, '#11101e')
  bg.addColorStop(1, '#08080c')
  c.fillStyle = bg
  c.fillRect(0, 0, 800, 640)
  const lilac = '#c99aff', muted = '#bdb9d2', ice = '#67e8f9', white = '#fcfbff'
  const gradient = c.createLinearGradient(45, 165, 198, 295)
  gradient.addColorStop(0, '#b453ff')
  gradient.addColorStop(1, '#23ddf6')
  function label(text: string, x: number, y: number, size = 18, color = white, weight = 600, align: CanvasTextAlign = 'left', width = 700) {
    c.fillStyle = color
    c.textAlign = align
    c.font = `${weight} ${size}px "Space Grotesk Variable", sans-serif`
    c.fillText(text, x, y, width)
  }
  function line(x: number, y: number, end: number, color = '#363046') {
    c.beginPath()
    c.moveTo(x, y)
    c.lineTo(end, y)
    c.lineWidth = 1
    c.strokeStyle = color
    c.stroke()
  }
  c.drawImage(ghost, 38, 22, 60, 60)
  label('GhostBeat', 105, 62, 30, white, 700)
  label(describe(attempt), 754, 57, 17, muted, 500, 'right', 467)
  line(45, 104, 755)
  c.beginPath()
  c.arc(121, 212, 71, 0, Math.PI * 2)
  c.strokeStyle = gradient
  c.lineWidth = 6
  c.shadowColor = '#a855f7'
  c.shadowBlur = 24
  c.stroke()
  c.shadowBlur = 0
  label(stats.rank, 121, 235, 66, white, 700, 'center')
  label(percent(stats.accuracy), 227, 227, 67, white, 700)
  label('ACCURACY', 230, 262, 15, muted)
  label(number(stats.score) + ' / 100,000', 754, 200, 25, ice, 700, 'right')
  label(number(stats.longest) + (attempt.config.mode === 'Endless' ? ' beat streak' : ' max combo'), 754, 242, 20, muted, 500, 'right')
  grades.forEach((g, index) => {
    label(g + '  ' + number(stats.counts[g]), 46 + index * 147, 337, 19,
      [ice, lilac, '#8edad1', '#ffd476', '#ff8bb1'][index], 600, 'left', 138)
  })
  line(45, 362, 755)
  label('OFFSET', 46, 408, 15, muted)
  label('TEMPO DRIFT', 289, 408, 15, muted)
  label('MEAN ABS. ERROR', 549, 408, 15, muted)
  label(ms(stats.offset), 46, 452, 30)
  label(stats.slope === null ? '—' : ms(stats.slope) + '/beat', 289, 452, 30, white, 600, 'left', 245)
  label(ms(stats.mae, false), 549, 452, 30)
  line(45, 490, 755)
  label(takeaway(stats), 46, 544, 20, lilac, 500, 'left', 708)
  label('When the beat disappears, can you keep it alive?', 46, 598, 17, muted, 500)
  label((attempt.config.day ?? attempt.completedAt.slice(0, 10)) + ' UTC', 754, 598, 17, muted, 500, 'right')
  const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'))
  if (!blob) throw new Error('Image export failed')
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `GhostBeat-${attempt.config.mode}-${attempt.config.day ?? attempt.completedAt.slice(0, 10)}.png`
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 30000)
}
