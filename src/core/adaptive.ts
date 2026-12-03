import type { Concept } from '../content/concepts.ts'
import type { AttemptEvent, Skill, TeachingMethod } from './events.ts'
import { teachingMethods } from './events.ts'
import type { Profile } from './profile.ts'
import { conceptState, firstAttempts } from './profile.ts'
import type { Prefs } from './prefs.ts'

/** Wilson score interval for a success rate; honest bounds for small samples. */
export function wilson(successes: number, total: number, z = 1.96) {
  if (!total) return { low: 0, high: 1, rate: 0 }
  const p = successes / total
  const denominator = 1 + z * z / total
  const centre = (p + z * z / (2 * total)) / denominator
  const margin = z * Math.sqrt(p * (1 - p) / total + z * z / (4 * total * total)) / denominator
  return { low: Math.max(0, centre - margin), high: Math.min(1, centre + margin), rate: p }
}

export const focusSkills: Record<string, Skill[]> = {
  blunders: ['tactics', 'defense'], openings: ['openings'], calculation: ['calculation'], tactics: ['tactics'],
  strategy: ['strategy', 'positional', 'middlegame'], defense: ['defense'], mates: ['checkmates'], endgames: ['endgames'],
}

/** The player's best current estimate on the shared scale, and how it was obtained. */
export function currentLevel(profile: Profile) {
  return profile.puzzle.rating ?? profile.playing.rating ?? profile.start.rating
}

export interface Reason { text: string; weight: number }
export interface Recommendation { concept: Concept; score: number; reasons: Reason[]; state: ReturnType<typeof conceptState> }

/** Mistake motifs from the player's own reviewed games, per concept id. */
export function gameMotifs(profile: Profile) {
  const motifs = new Map<string, { found: number; missed: number; games: number }>()
  for (const game of profile.games.slice(-30)) {
    for (const [motif, stat] of Object.entries(game.review?.motifs ?? {})) {
      const entry = motifs.get(motif) ?? { found: 0, missed: 0, games: 0 }
      entry.found += stat.found
      entry.missed += stat.missed
      if (stat.missed) entry.games += 1
      motifs.set(motif, entry)
    }
  }
  return motifs
}

/** Detector motifs to concepts. Only verified detectors appear here. */
export const motifConcept: Record<string, string> = {
  'loose-piece': 'hanging-pieces', 'knight-fork': 'forks', 'forced-mate': 'mate-in-two', 'back-rank-mate': 'back-rank',
}

/**
 * Ranks concepts for this player. Every score comes with the measured reasons behind it, so "Why this?" always has
 * a real answer. Nothing generic: with no evidence, the only reason given is the honest one (fits your stated level).
 */
export function recommend(profile: Profile, prefs: Prefs, all: Concept[], now = Date.now()): Recommendation[] {
  const level = currentLevel(profile)
  const measured = profile.puzzle.rating !== null || profile.playing.rating !== null
  const motifs = gameMotifs(profile)
  const themeStats = new Map<string, { solved: number; total: number }>()
  for (const attempt of firstAttempts(profile.attempts)) {
    for (const theme of attempt.themes ?? []) {
      const stat = themeStats.get(theme) ?? { solved: 0, total: 0 }
      stat.total += 1
      if (attempt.success && !attempt.hints && !attempt.revealed) stat.solved += 1
      themeStats.set(theme, stat)
    }
  }
  const focus = new Set(prefs.goals.focus.flatMap((goal) => focusSkills[goal] ?? []))
  const referenceSkill = profile.puzzle.rating ?? level

  return all.map((concept): Recommendation => {
    const progress = profile.concepts.get(concept.id)
    const state = conceptState(progress, now)
    const reasons: Reason[] = []
    if (state === 'mastered') return { concept, score: -100, reasons: [{ text: 'Already mastered and not due for review.', weight: -100 }], state }
    if (state === 'review') reasons.push({ text: 'A retention check is due for a concept you mastered.', weight: 45 })
    if (state === 'learning') reasons.push({ text: 'You started this and haven’t finished the cycle yet.', weight: 12 })

    const [low, high] = concept.band
    if (level >= low && level <= high) reasons.push({ text: measured ? 'It fits your current level (about ' + Math.round(level / 10) * 10 + ').' : 'It fits the starting level you chose (about ' + Math.round(level / 10) * 10 + '; not yet measured).', weight: 15 })
    else if (level < low) reasons.push({ text: 'It is usually studied above your current level.', weight: -Math.min(40, (low - level) / 10) })
    else reasons.push({ text: 'It is usually studied below your current level.', weight: -Math.min(30, (level - high) / 20) })

    for (const skill of concept.skills) {
      const rating = profile.skills[skill]
      if (rating.rating !== null && rating.rating < referenceSkill - 100) {
        reasons.push({ text: 'Your ' + skill + ' rating (' + rating.rating + ', range ' + rating.low + '–' + rating.high + ') is below your puzzle rating (' + referenceSkill + ').', weight: 25 })
        break
      }
    }
    if ('themes' in concept.practice) {
      const stat = concept.practice.themes.reduce((sum, theme) => {
        const entry = themeStats.get(theme)
        return entry ? { solved: sum.solved + entry.solved, total: sum.total + entry.total } : sum
      }, { solved: 0, total: 0 })
      if (stat.total >= 6 && wilson(stat.solved, stat.total).high < 0.55) {
        reasons.push({ text: 'You solved ' + stat.solved + ' of ' + stat.total + ' puzzles on this theme without help.', weight: 25 })
      }
    }
    for (const [motif, concept_] of Object.entries(motifConcept)) {
      const stat = motifs.get(motif)
      if (concept_ === concept.id && stat && stat.missed >= 2 && stat.games >= 2) {
        reasons.push({ text: 'In your reviewed games you missed this ' + stat.missed + ' times across ' + stat.games + ' games.', weight: 35 })
      }
    }
    if (concept.skills.some((skill) => focus.has(skill))) reasons.push({ text: 'It matches a focus goal you chose.', weight: 20 })
    const missing = concept.prereqs.filter((id) => conceptState(profile.concepts.get(id), now) === 'unassessed')
    if (missing.length && concept.stage !== 'fundamentals' && level < concept.band[0] + 200) {
      reasons.push({ text: 'It builds on concepts you haven’t practised yet.', weight: -12 })
    }
    return { concept, score: reasons.reduce((sum, reason) => sum + reason.weight, 0), reasons: reasons.filter((reason) => reason.weight > 0), state }
  }).sort((a, b) => b.score - a.score || a.concept.band[0] - b.concept.band[0])
}

export interface Puzzle { id: string; fen: string; moves: string[]; rating: number; themes: string[]; url: string; openings: string[] }

/** Recent independent results on items near this level: the adaptive target moves gradually, never in jumps. */
export function adaptiveOffset(attempts: AttemptEvent[]) {
  const recent = [...attempts].sort((a, b) => b.at - a.at).slice(0, 8)
  if (recent.length < 4) return 0
  const rate = recent.filter((attempt) => attempt.success && !attempt.hints && !attempt.revealed).length / recent.length
  return rate >= 0.8 ? 75 : rate >= 0.65 ? 30 : rate <= 0.3 ? -125 : rate <= 0.45 ? -50 : 0
}

/** True when the player failed the last three attempts on a concept: offer something easier or a different method. */
export function struggling(attempts: AttemptEvent[], concept?: string) {
  const recent = attempts.filter((attempt) => !concept || attempt.concept === concept).sort((a, b) => b.at - a.at).slice(0, 3)
  return recent.length === 3 && recent.every((attempt) => !attempt.success || attempt.revealed)
}

export interface PuzzleQuery { themes?: string[]; target: number; spread?: number; exclude?: Set<string>; seed?: number; avoidThemes?: string[] }

/**
 * Picks an unseen puzzle near the target rating. Fresh items first: assessment never reuses a seen puzzle.
 * Theme filters are honoured; the window widens only when nothing is left nearby.
 */
export function pickPuzzle(puzzles: Puzzle[], query: PuzzleQuery): Puzzle | undefined {
  const pool = puzzles.filter((puzzle) => !query.exclude?.has(puzzle.id) && (!query.themes?.length || puzzle.themes.some((theme) => query.themes!.includes(theme))))
  if (!pool.length) return undefined
  for (const spread of [query.spread ?? 100, 200, 350, 600, 3000]) {
    const near = pool.filter((puzzle) => Math.abs(puzzle.rating - query.target) <= spread)
    if (!near.length) continue
    const preferred = query.avoidThemes?.length ? near.filter((puzzle) => !puzzle.themes.some((theme) => query.avoidThemes!.includes(theme))) : near
    const choices = preferred.length ? preferred : near
    const seed = query.seed ?? Date.now()
    return choices[Math.abs(Math.floor(seed * 9301 + 49297)) % choices.length]
  }
  return undefined
}

/**
 * Teaching experiments. For each method, the success rate of the first independent attempt that followed it.
 * Methods with too little data are tried first (round robin); after that the best measured method is preferred,
 * with a different one every fifth time so the measurement stays current. No permanent "learning style" label.
 */
export function teachingStats(attempts: AttemptEvent[]) {
  return teachingMethods.map((method) => {
    const after = attempts.filter((attempt) => attempt.method === method)
    const solved = after.filter((attempt) => attempt.success && !attempt.hints && !attempt.revealed).length
    return { method, solved, total: after.length, ...wilson(solved, after.length) }
  })
}

export function chooseMethod(attempts: AttemptEvent[], exclude: TeachingMethod[] = [], round = 0): TeachingMethod {
  const stats = teachingStats(attempts).filter((stat) => !exclude.includes(stat.method))
  const untested = stats.filter((stat) => stat.total < 4)
  if (untested.length) return untested[round % untested.length].method
  const ranked = [...stats].sort((a, b) => b.low - a.low)
  return round % 5 === 4 && ranked[1] ? ranked[1].method : ranked[0].method
}

export type TaskKind = 'review-mistakes' | 'retention' | 'learn' | 'guided' | 'independent' | 'applied'
export interface DailyTask { kind: TaskKind; minutes: number; concept?: string; count: number; reason: string }

/**
 * Daily Training: review → concept → guided practice → independent practice → applied practice, scaled to the time
 * the player has. Every task carries the reason it was chosen.
 */
export function dailyPlan(profile: Profile, prefs: Prefs, all: Concept[], now = Date.now(), minutes = prefs.goals.minutes): DailyTask[] {
  const tasks: DailyTask[] = []
  let left = minutes
  const due = profile.cards.filter((card) => card.due <= now)
  if (due.length) {
    const count = Math.min(due.length, minutes <= 10 ? 2 : 4)
    tasks.push({ kind: 'review-mistakes', minutes: Math.ceil(count * 1.5), count, reason: due.length + ' saved mistake' + (due.length === 1 ? ' is' : 's are') + ' due for spaced review.' })
    left -= Math.ceil(count * 1.5)
  }
  const ranked = recommend(profile, prefs, all, now)
  const retention = ranked.find((item) => item.state === 'review')
  if (retention && left >= 4) {
    tasks.push({ kind: 'retention', minutes: 3, concept: retention.concept.id, count: 3, reason: 'Retention check: you mastered ' + retention.concept.title.toLowerCase() + ', and memory fades without review.' })
    left -= 3
  }
  const next = ranked.find((item) => item.state !== 'review' && item.score > -100)
  if (next) {
    const why = next.reasons[0]?.text ?? 'It is next in your path.'
    if (next.state === 'unassessed' && left >= 4) { tasks.push({ kind: 'learn', minutes: 3, concept: next.concept.id, count: 1, reason: why }); left -= 3 }
    if (left >= 3) {
      const count = left >= 12 ? 4 : 2
      tasks.push({ kind: 'guided', minutes: count * 1.5, concept: next.concept.id, count, reason: 'Practise ' + next.concept.title.toLowerCase() + ' with the coach beside you.' })
      left -= count * 1.5
    }
  }
  if (left >= 3) {
    const applied = left >= 14 ? 10 : 0
    const count = Math.max(2, Math.floor((left - applied) / 1.5))
    tasks.push({ kind: 'independent', minutes: count * 1.5, count, reason: 'Mixed puzzles at your level, weighted toward your weaker themes.' })
    left -= count * 1.5
    if (applied) tasks.push({ kind: 'applied', minutes: applied, count: 1, reason: 'Use what you practised in a real game against a matched opponent.' })
  }
  return tasks
}
