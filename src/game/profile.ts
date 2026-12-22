import {
  type GameConfig, type Slot, type Stats, clamp, defaultConfig, difficulties, lengths,
  modes, summarize, tempo,
} from './rules'

export const voices = ['Pulse', 'Wood', 'Glass', 'Snap'] as const
export const themes = [
  { id: 'spectral', name: 'Spectral', hue: '#a855f7', accent: '#22d3ee', requirement: 'Available from the start' },
  { id: 'sorbet', name: 'Sunset', hue: '#ff667d', accent: '#ffbd52', requirement: 'Finish a round' },
  { id: 'mint', name: 'Aurora', hue: '#24dba8', accent: '#87aaff', requirement: 'Earn an S or S+' },
  { id: 'nova', name: 'Supernova', hue: '#727aff', accent: '#ff72d2', requirement: 'Complete Hard' },
] as const
export type Theme = typeof themes[number]['id']
export const defaultKeys = ['Space', 'KeyZ', 'KeyX']
export type Settings = {
  mute: boolean
  beat: number
  ui: number
  voice: typeof voices[number]
  offset: number
  keys: string[]
  reduced: boolean
  contrast: boolean
  ripples: boolean
  particles: boolean
  theme: Theme
}
export function defaults(): Settings {
  return {
    mute: false, beat: 72, ui: 30, voice: 'Pulse', offset: 0, keys: [...defaultKeys],
    reduced: typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches,
    contrast: false, ripples: true, particles: true, theme: 'spectral',
  }
}

export type Attempt = {
  config: GameConfig
  slots: Slot[]
  completedAt: string
  /** Length of each visited stage, including a partially played final stage. */
  stages: number[]
}
export type Best = { score: number; accuracy: number; streak: number }
export type Entry = Best & { config: GameConfig; completedAt: string; rank: string; stageCount: number }
export type Progress = {
  rounds: number
  topAccuracy: number
  hard: boolean
  perfect: boolean
}
export type Library = {
  history: Entry[]
  bests: Record<string, Best>
  progress: Progress
}
export const blank = (): Library => ({
  history: [], bests: {},
  progress: { rounds: 0, topAccuracy: 0, hard: false, perfect: false },
})
export function unlocked(theme: Theme, progress: Progress) {
  switch (theme) {
    case 'spectral': return true
    case 'sorbet': return progress.rounds > 0
    case 'mint': return progress.topAccuracy >= 95
    case 'nova': return progress.hard
  }
}

export function recordKey(c: GameConfig) {
  return [c.mode, c.bpm, lengths[c.difficulty], c.day ?? ''].join(':')
}
export const getBest = (library: Library, config: GameConfig): Best | undefined =>
  config.mode === 'Practice' ? undefined : library.bests[recordKey(config)]

export function saveAttempt(library: Library, attempt: Attempt, stats: Stats = summarize(attempt.slots)) {
  const { config, completedAt, stages } = attempt
  const { accuracy, score, rank, longest } = stats
  const previous = getBest(library, config)
  const endless = config.mode === 'Endless'
  const personalBest = config.mode !== 'Practice' &&
    (!previous || (endless ? longest > previous.streak : score > previous.score))
  const best = { score, accuracy, streak: longest }
  const entry: Entry = { config, completedAt, stageCount: stages.length, rank, ...best }
  const old = library.progress
  const progress = {
    rounds: old.rounds + 1,
    topAccuracy: Math.max(old.topAccuracy, accuracy),
    hard: old.hard || config.difficulty === 'Hard' || (endless && stages.length > 3),
    perfect: old.perfect || accuracy === 100,
  }
  const next: Library = {
    history: [entry, ...library.history].slice(0, 100),
    bests: personalBest ? { ...library.bests, [recordKey(config)]: best } : library.bests,
    progress,
  }
  const rewards: string[] = themes.filter(t => unlocked(t.id, progress) && !unlocked(t.id, old))
    .map(t => t.name + ' theme')
  if (!old.perfect && progress.perfect) rewards.push('Perfect apparition')
  return { next, personalBest, rewards }
}

export const storage = {
  settings: 'ghostbeat.v1.settings',
  selection: 'ghostbeat.v1.selection',
  library: 'ghostbeat.v1.library',
}

const bounded = (n: unknown, fallback: number, min: number, max: number) =>
  typeof n === 'number' && Number.isFinite(n) ? clamp(Math.round(n), min, max) : fallback

export function canBind(code: string) {
  return /^(Space|Key[A-Z]|Digit[0-9]|Numpad[0-9]|Arrow(Up|Down|Left|Right)|Comma|Period|Slash|Semicolon|Quote|BracketLeft|BracketRight|Minus|Equal|Backquote|Backslash)$/.test(code)
}
export function keyName(code: string) {
  const names: Record<string, string> = {
    ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→',
    Comma: ',', Period: '.', Slash: '/', Semicolon: ';', Quote: "'", BracketLeft: '[', BracketRight: ']',
    Minus: '−', Equal: '=', Backquote: '`', Backslash: '\\',
  }
  return names[code] ?? code.replace(/^(Key|Digit)/, '').replace('Numpad', 'Num ')
}

function read<T extends object>(key: string): Partial<T> {
  try {
    const parsed = JSON.parse(localStorage.getItem(key) || 'null')
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch { return {} }
}
export function loadSettings(progress: Progress): Settings {
  const s = read<Settings>(storage.settings)
  const d = defaults()
  for (const field of ['mute', 'reduced', 'contrast', 'ripples', 'particles'] as const) {
    if (typeof s[field] === 'boolean') d[field] = s[field]
  }
  d.beat = bounded(s.beat, d.beat, 0, 100)
  d.ui = bounded(s.ui, d.ui, 0, 100)
  d.offset = bounded(s.offset, 0, -200, 200)
  if (s.voice && voices.includes(s.voice)) d.voice = s.voice
  if (s.theme && unlocked(s.theme, progress)) d.theme = s.theme
  if (Array.isArray(s.keys) && s.keys.length === 3 && s.keys.every(canBind)
    && new Set(s.keys).size === 3) d.keys = s.keys
  return d
}
function isConfig(c: GameConfig | undefined): c is GameConfig {
  return !!c && modes.includes(c.mode) && difficulties.includes(c.difficulty)
    && tempo(c.bpm) === c.bpm && typeof c.practiceGuide === 'boolean'
}
export function loadSelection(): GameConfig {
  const selection = read<GameConfig>(storage.selection)
  return isConfig(selection as GameConfig) ? selection as GameConfig : defaultConfig
}

function validBest(b: Best) {
  return b && Number.isFinite(b.accuracy) && Number.isFinite(b.score) && Number.isFinite(b.streak)
}
export function loadLibrary(): Library {
  const { history, bests, progress } = read<Library>(storage.library)
  const library = blank()
  if (Array.isArray(history)) {
    library.history = history.filter(e => validBest(e) && isConfig(e.config) && typeof e.rank === 'string' &&
      Number.isFinite(Date.parse(e.completedAt))).slice(0, 100)
  }
  if (bests && typeof bests === 'object') {
    library.bests = Object.fromEntries(Object.entries(bests).filter(([, b]) => validBest(b)))
  }
  if (progress && Number.isFinite(progress.rounds) && Number.isFinite(progress.topAccuracy)) {
    library.progress = {
      rounds: progress.rounds, topAccuracy: progress.topAccuracy,
      hard: progress.hard === true, perfect: progress.perfect === true,
    }
  }
  return library
}
export function persist(key: string, value: Settings | GameConfig | Library) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
    return true
  } catch { return false }
}
