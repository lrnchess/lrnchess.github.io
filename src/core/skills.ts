import type { Skill } from './events.ts'

/** Which skills a Lichess puzzle measures, from its themes. Every puzzle measures tactics. */
export function puzzleSkills(themes: string[]): Skill[] {
  const set = new Set<Skill>(['tactics'])
  for (const theme of themes) {
    if (/mate/i.test(theme)) set.add('checkmates')
    if (theme === 'defensiveMove' || theme === 'equality') set.add('defense')
    if (/endgame/i.test(theme) || theme === 'zugzwang' || theme === 'promotion' || theme === 'underPromotion') set.add('endgames')
    if (theme === 'opening') set.add('openings')
    if (theme === 'middlegame' || theme === 'kingsideAttack' || theme === 'queensideAttack' || theme === 'exposedKing') set.add('middlegame')
    if (theme === 'long' || theme === 'veryLong' || theme === 'mateIn3' || theme === 'mateIn4' || theme === 'mateIn5') set.add('calculation')
    if (theme === 'quietMove' || theme === 'advancedPawn' || theme === 'zugzwang') set.add('positional')
  }
  return [...set]
}

/** A skill only counts as assessed after this many counted results; until then the profile shows "not assessed". */
export const SKILL_MIN = 8
export const PUZZLE_MIN = 5
export const GAMES_MIN = 3

/** Rating deviation of each evidence source's difficulty. */
export const PUZZLE_RD = 75, EXERCISE_RD = 150, ENGINE_RD = 150

export const skillNames: Record<Skill, string> = { tactics: 'Tactics', checkmates: 'Checkmates', calculation: 'Calculation', defense: 'Defence', openings: 'Openings', middlegame: 'Middlegame',
  strategy: 'Strategy', positional: 'Positional play', endgames: 'Endgames', visualization: 'Visualization' }
