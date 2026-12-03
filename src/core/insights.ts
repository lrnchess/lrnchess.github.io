import type { Skill } from './events.ts'
import { skills } from './events.ts'
import { gameMotifs, motifConcept, wilson } from './adaptive.ts'
import type { Profile } from './profile.ts'
import { skillNames } from './skills.ts'

/**
 * What lrnchess can honestly say about a player: strengths, weaknesses and habits, each with the measured evidence
 * behind it. Nothing is claimed without enough data; "likely" marks a lean that more evidence may still overturn.
 */
export interface Insight {
  kind: 'strength' | 'weakness' | 'habit'
  /** 'clear' when the 95% range supports it; 'likely' when only about one standard deviation does. */
  confidence: 'clear' | 'likely'
  title: string
  evidence: string
  skill?: Skill
  concept?: string
  /** Larger is more notable; used for ordering only. */
  weight: number
}

/** Skills that puzzles can measure; the rest need other exercises and stay unknown until those exist. */
export const puzzleMeasured: Skill[] = ['tactics', 'checkmates', 'calculation', 'defense', 'openings', 'middlegame', 'positional', 'endgames']

const motifName: Record<string, string> = { 'loose-piece': 'loose piece', 'knight-fork': 'knight fork', 'forced-mate': 'forced mate', 'back-rank-mate': 'back-rank mate' }

export function insights(profile: Profile): { found: Insight[]; unknown: Skill[]; reference: number | null } {
  const found: Insight[] = []
  const assessed = skills.filter((skill) => profile.skills[skill].rating !== null)
  const unknown = skills.filter((skill) => profile.skills[skill].rating === null)

  // Skills are compared with the player's own overall level, so "strength" means relative to you, not to others.
  const reference = profile.puzzle.rating ?? (assessed.length >= 3 ? Math.round(assessed.reduce((sum, skill) => sum + profile.skills[skill].rating!, 0) / assessed.length) : null)
  if (reference !== null) for (const skill of assessed) {
    const summary = profile.skills[skill]
    const gap = summary.rating! - reference
    const confidence = Math.abs(gap) >= 2 * summary.rd ? 'clear' : Math.abs(gap) >= summary.rd ? 'likely' : null
    if (!confidence || Math.abs(gap) < 60) continue
    found.push({ kind: gap > 0 ? 'strength' : 'weakness', confidence, skill, weight: Math.abs(gap) / summary.rd,
      title: skillNames[skill],
      evidence: skillNames[skill] + ' estimate ' + summary.rating + ' (range ' + summary.low + '–' + summary.high + ') against your overall ' + reference + ', from ' + summary.samples + ' counted results.' })
  }

  // Motifs from reviewed games, normalised by how often each chance came up.
  for (const [motif, stat] of gameMotifs(profile)) {
    const chances = stat.found + stat.missed
    if (chances < 4) continue
    const missed = wilson(stat.missed, chances), spotted = wilson(stat.found, chances)
    const name = motifName[motif] ?? motif.replace(/-/g, ' ')
    const evidence = 'Found ' + stat.found + ' of ' + chances + ' ' + name + ' chances in your reviewed games.'
    if (missed.low > 0.5 || missed.rate >= 0.6) found.push({ kind: 'weakness', confidence: missed.low > 0.5 ? 'clear' : 'likely', concept: motifConcept[motif], weight: 1 + missed.rate * 2, title: 'Spotting the ' + name, evidence })
    else if (spotted.low > 0.6 || spotted.rate >= 0.8) found.push({ kind: 'strength', confidence: spotted.low > 0.6 ? 'clear' : 'likely', concept: motifConcept[motif], weight: 1 + spotted.rate, title: 'Spotting the ' + name, evidence })
  }

  // Forgetting: a mastered concept that failed a later retention check.
  for (const progress of profile.concepts.values()) {
    if (!progress.retentionFailures) continue
    found.push({ kind: 'weakness', confidence: 'clear', concept: progress.concept, weight: 1 + progress.retentionFailures,
      title: 'Keeping a mastered concept', evidence: 'Failed ' + progress.retentionFailures + ' retention check' + (progress.retentionFailures === 1 ? '' : 's') + ' after mastering it.' })
  }

  // Hint reliance is a habit, not a skill. Only reported with a real sample.
  if (profile.assistedShare !== null && profile.attempts.length >= 20 && profile.assistedShare >= 0.4) {
    found.push({ kind: 'habit', confidence: 'clear', weight: profile.assistedShare * 2, title: 'Reaching for hints',
      evidence: 'Hints or solutions were used in ' + Math.round(profile.assistedShare * 100) + '% of ' + profile.attempts.length + ' attempts. Trying alone first builds the skill faster.' })
  }

  found.sort((a, b) => (a.confidence === b.confidence ? 0 : a.confidence === 'clear' ? -1 : 1) || b.weight - a.weight)
  return { found, unknown, reference }
}
