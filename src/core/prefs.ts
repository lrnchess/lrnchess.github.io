import { isHex } from './color.ts'
/**
 * Small, synchronously readable preferences (look, sound, coach, goals, onboarding) live in localStorage so the first
 * paint already uses the player's theme. Learning history lives in IndexedDB (see data/store.ts).
 * The decoder repairs field by field: one bad value never resets the rest of a player's choices.
 */

export const personalities = ['supportive', 'analytical', 'direct', 'challenging'] as const
export const plumages = ['gold', 'snow', 'ember', 'slate', 'moss'] as const
export const accessories = ['none', 'scarf', 'monocle', 'cap', 'bowtie'] as const
export const ambitions = ['fun', 'confidence', 'potential', 'elo', 'competitive', 'grandmaster', 'custom'] as const
export const focusGoals = ['blunders', 'openings', 'calculation', 'tactics', 'strategy', 'defense', 'mates', 'endgames'] as const
export const sessionLengths = [5, 10, 15, 20, 30, 60] as const
export const ratingTargets = [600, 800, 1000, 1200, 1500, 1800, 2000, 2200, 2500] as const
export const siteThemes = ['obsidian', 'walnut', 'ivory', 'midnight'] as const
export const wallpapers = ['atelier', 'constellation', 'diagonals', 'squares', 'scoresheet', 'plain'] as const
export const soundPacks = ['classic', 'tournament', 'soft', 'marble', 'digital', 'retro', 'silent'] as const
export const pieceSetIds = ['classic', 'merida', 'chessnut', 'spatial', 'fantasy', 'celtic', 'papercut', 'rhosgfx', 'kiwen-suwi'] as const
export const materials = ['flat', 'wood', 'marble', 'granite'] as const
export const navItems = ['home', 'play', 'train', 'learn', 'review', 'analyze', 'progress', 'library'] as const

export type Personality = typeof personalities[number]
export type NavItem = typeof navItems[number]
export interface CoachPrefs {
  name: string
  /** One of the original plumages, or any #rrggbb the player picked. */
  plumage: typeof plumages[number] | string
  accessory: typeof accessories[number]
  personality: Personality
  explanation: 'short' | 'balanced' | 'detailed'
  feedback: 'gentle' | 'balanced' | 'blunt'
  assistance: 'minimal' | 'standard' | 'generous'
}
export interface Prefs {
  version: 1
  name: string
  language: 'en' | 'pl'
  onboarding: { done: boolean; step: number; tutorialDone: boolean; experienced?: boolean }
  coach: CoachPrefs
  look: {
    theme: typeof siteThemes[number]
    wallpaper: typeof wallpapers[number]
    /** Page background colour as #rrggbb, or '' to follow the theme. */
    background: string
    board: string
    material: typeof materials[number]
    pieces: typeof pieceSetIds[number]
    coordinates: boolean
    legalDots: boolean
    animation: 'system' | 'full' | 'reduced' | 'off'
    /** The checkerboard sweep between pages. */
    pageTransition: boolean
    /** How a Brilliant move is celebrated: the full thunderstrike, a calm glow, or nothing. */
    celebration: 'cinematic' | 'calm' | 'off'
    textSize: 1 | 1.1 | 1.2
    performance: boolean
    colorblind: boolean
  }
  sound: { pack: typeof soundPacks[number]; volume: number; muted: string[]; lessons: boolean; /** Thunder and chimes for Brilliant and Great, 0 to 1. */ celebration: number }
  goals: { ambition: typeof ambitions[number]; target?: number; custom?: string; focus: string[]; minutes: number }
  nav: { hidden: NavItem[] }
  /** Player edits to the coach-built learning path. */
  path: { pinned: string[]; removed: string[] }
  /** Best stars (1–3) in each "Meet the pieces" mini game, keyed by piece and game: r0, r1, b0 … p1. */
  pieceGames: Record<string, number>
}

export const defaultCoach: CoachPrefs = {
  name: 'Mira', plumage: 'gold', accessory: 'none', personality: 'supportive',
  explanation: 'balanced', feedback: 'balanced', assistance: 'standard',
}

/** Few cores or little memory: start new visitors in performance mode. Saved choices are never changed. */
const weakDevice = typeof navigator !== 'undefined' && ((navigator.hardwareConcurrency || 8) <= 4 || ((navigator as { deviceMemory?: number }).deviceMemory ?? 8) <= 2)

export const defaultPrefs: Prefs = {
  version: 1, name: '', language: 'en',
  onboarding: { done: false, step: 0, tutorialDone: false },
  coach: defaultCoach,
  look: { theme: 'obsidian', wallpaper: 'atelier', background: '', board: 'atelier', material: 'flat', pieces: 'classic', coordinates: true, legalDots: true,
    animation: 'system', pageTransition: true, celebration: 'cinematic', textSize: 1, performance: weakDevice, colorblind: false },
  sound: { pack: 'classic', volume: 0.6, muted: [], lessons: true, celebration: 0.8 },
  goals: { ambition: 'potential', focus: [], minutes: 15 },
  nav: { hidden: [] },
  path: { pinned: [], removed: [] },
  pieceGames: {},
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)
const pick = <T extends string>(value: unknown, options: readonly T[], fallback: T): T => options.includes(value as T) ? value as T : fallback
const bool = (value: unknown, fallback: boolean) => typeof value === 'boolean' ? value : fallback
const text = (value: unknown, fallback: string, max = 40) => typeof value === 'string' && value.length <= max ? value : fallback
const numberIn = (value: unknown, min: number, max: number, fallback: number) => typeof value === 'number' && value >= min && value <= max ? value : fallback

export function decodePrefs(raw: unknown): Prefs {
  const d = defaultPrefs
  if (!isObject(raw)) return structuredClone(d)
  const o = isObject(raw.onboarding) ? raw.onboarding : {}
  const co = isObject(raw.coach) ? raw.coach : {}
  const l = isObject(raw.look) ? raw.look : {}
  const s = isObject(raw.sound) ? raw.sound : {}
  const g = isObject(raw.goals) ? raw.goals : {}
  const n = isObject(raw.nav) ? raw.nav : {}
  const p = isObject(raw.path) ? raw.path : {}
  const ids = (value: unknown) => Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string' && item.length < 60).slice(0, 60) : []
  return {
    version: 1,
    name: text(raw.name, '', 30).trim(),
    language: pick(raw.language, ['en', 'pl'] as const, 'en'),
    onboarding: { done: bool(o.done, false), step: numberIn(o.step, 0, 20, 0), tutorialDone: bool(o.tutorialDone, false),
      experienced: typeof o.experienced === 'boolean' ? o.experienced : undefined },
    coach: {
      name: text(co.name, d.coach.name, 24).trim() || d.coach.name,
      plumage: isHex(co.plumage) ? co.plumage.toLowerCase() : pick(co.plumage, plumages, d.coach.plumage), accessory: pick(co.accessory, accessories, d.coach.accessory),
      personality: pick(co.personality, personalities, d.coach.personality),
      explanation: pick(co.explanation, ['short', 'balanced', 'detailed'] as const, d.coach.explanation),
      feedback: pick(co.feedback, ['gentle', 'balanced', 'blunt'] as const, d.coach.feedback),
      assistance: pick(co.assistance, ['minimal', 'standard', 'generous'] as const, d.coach.assistance),
    },
    look: {
      theme: pick(l.theme, siteThemes, d.look.theme), wallpaper: pick(l.wallpaper, wallpapers, d.look.wallpaper),
      background: typeof l.background === 'string' && /^#[0-9a-f]{6}$/i.test(l.background) ? l.background.toLowerCase() : '',
      board: text(l.board, d.look.board, 30), material: pick(l.material, materials, d.look.material),
      pieces: pick(l.pieces, pieceSetIds, d.look.pieces), coordinates: bool(l.coordinates, true), legalDots: bool(l.legalDots, true),
      animation: pick(l.animation, ['system', 'full', 'reduced', 'off'] as const, d.look.animation), pageTransition: bool(l.pageTransition, true),
      celebration: pick(l.celebration, ['cinematic', 'calm', 'off'] as const, 'cinematic'),
      textSize: pick(l.textSize as never, [1, 1.1, 1.2] as never[], 1 as never),
      performance: bool(l.performance, d.look.performance), colorblind: bool(l.colorblind, false),
    },
    sound: { pack: pick(s.pack, soundPacks, d.sound.pack), volume: numberIn(s.volume, 0, 1, d.sound.volume),
      muted: Array.isArray(s.muted) ? s.muted.filter((item): item is string => typeof item === 'string').slice(0, 20) : [],
      lessons: bool(s.lessons, true), celebration: numberIn(s.celebration, 0, 1, d.sound.celebration) },
    goals: {
      ambition: pick(g.ambition, ambitions, d.goals.ambition),
      target: numberIn(g.target, 100, 3000, NaN) || undefined,
      custom: typeof g.custom === 'string' ? g.custom.slice(0, 120) : undefined,
      focus: Array.isArray(g.focus) ? g.focus.filter((item): item is string => (focusGoals as readonly unknown[]).includes(item)) : [],
      minutes: pick(g.minutes as never, sessionLengths as unknown as never[], 15 as never),
    },
    nav: { hidden: Array.isArray(n.hidden) ? n.hidden.filter((item): item is NavItem => (navItems as readonly unknown[]).includes(item) && item !== 'home') : [] },
    path: { pinned: ids(p.pinned), removed: ids(p.removed) },
    pieceGames: isObject(raw.pieceGames) ? Object.fromEntries(Object.entries(raw.pieceGames).filter(([key, value]) => /^[rbqknp][01]$/.test(key) && [1, 2, 3].includes(value as number))) as Record<string, number> : {},
  }
}
