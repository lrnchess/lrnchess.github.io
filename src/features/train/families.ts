import { adaptiveOffset, currentLevel, pickPuzzle } from '../../core/adaptive.ts'
import type { Puzzle } from '../../core/adaptive.ts'
import type { AttemptContext, Skill } from '../../core/events.ts'
import type { Profile } from '../../core/profile.ts'
import { skillNames } from '../../core/skills.ts'
import { conceptById } from '../../content/concepts.ts'
import { loadEndgames, loadPuzzles } from '../../data/content.ts'
import type { Exercise } from './exercises.ts'
import { bestCaptureExercise, coordinateExercise, fromEndgame, fromPuzzle, pieceMoveExercise } from './exercises.ts'

export type Lab = 'puzzles' | 'threat' | 'calculation' | 'visualization' | 'checkmates' | 'endgame' | 'strategy'
export const labs: Record<Lab, { title: string; purpose: string }> = {
  puzzles: { title: 'Puzzles', purpose: 'Rated, adaptive and themed puzzles from real games.' },
  threat: { title: 'Threat lab', purpose: 'See what your opponent wants before it happens.' },
  calculation: { title: 'Calculation lab', purpose: 'Look further ahead, accurately.' },
  visualization: { title: 'Visualization lab', purpose: 'Know the board without looking.' },
  checkmates: { title: 'Mate lab', purpose: 'Recognise and finish mating patterns.' },
  endgame: { title: 'Endgame lab', purpose: 'Win won positions and hold drawn ones.' },
  strategy: { title: 'Strategy lab', purpose: 'Judge positions and find quiet plans.' },
}

export interface FamilyContext { profile: Profile; challenge: number; seen: Set<string>; index: number; orientation: 'w' | 'b'; seed: number }
export interface Family {
  id: string
  lab: Lab
  title: string
  purpose: string
  context: AttemptContext
  hints: boolean
  length: number
  skill?: Skill
  /** Survival: the session ends after this many misses. */
  lives?: number
  make: (context: FamilyContext) => Promise<Exercise | undefined>
}

/** Target difficulty: the relevant skill estimate, nudged by recent results and the coach's challenge level. */
function target(context: FamilyContext, skill?: Skill) {
  const base = (skill && context.profile.skills[skill].rating) || context.profile.puzzle.rating || currentLevel(context.profile)
  const recent = context.profile.attempts.filter((attempt) => attempt.family === 'puzzle')
  return base + adaptiveOffset(recent) + context.challenge
}

// Attempt keys are puzzle:<id>, with :check or :lesson appended inside lessons; the id is always the second part.
const puzzleId = (item: string) => item.split(':')[1]
const seenPuzzles = (context: FamilyContext) => new Set([...context.seen, ...context.profile.attempts.filter((attempt) => attempt.item.startsWith('puzzle:')).map((attempt) => puzzleId(attempt.item))])

const isMate = (puzzle: Puzzle) => puzzle.themes.some((theme) => theme.startsWith('mate'))

function themed(themes: string[] | undefined, skill?: Skill, options: { offset?: number; concept?: string; fresh?: boolean; allow?: (puzzle: Puzzle) => boolean } = {}) {
  return async (context: FamilyContext) => {
    const puzzles = options.allow ? (await loadPuzzles()).filter(options.allow) : await loadPuzzles()
    const puzzle = pickPuzzle(puzzles, { themes, target: target(context, skill) + (options.offset ?? 0), exclude: options.fresh === false ? context.seen : seenPuzzles(context), seed: context.seed + context.index })
      ?? pickPuzzle(puzzles, { themes, target: target(context, skill), exclude: context.seen, seed: context.seed + context.index })
    if (!puzzle) return undefined
    context.seen.add(puzzle.id)
    return fromPuzzle(puzzle, options.concept)
  }
}

export const families: Family[] = [
  { id: 'rated', lab: 'puzzles', title: 'Rated puzzles', purpose: 'Fresh puzzles, no hints. The only puzzles that measure your puzzle rating cleanly.', context: 'rated', hints: false, length: 10, make: themed(undefined) },
  { id: 'adaptive', lab: 'puzzles', title: 'Adaptive practice', purpose: 'Puzzles that follow your form, with the coach’s hints available.', context: 'practice', hints: true, length: 10, make: themed(undefined) },
  { id: 'mixed', lab: 'puzzles', title: 'Mixed themes', purpose: 'A spread of themes so no pattern is guessed from the label.', context: 'practice', hints: true, length: 12, make: themed(undefined, undefined, { offset: -50 }) },
  { id: 'survival', lab: 'puzzles', title: 'Survival', purpose: 'Difficulty climbs with each solve. Three misses end the run.', context: 'practice', hints: false, length: 50, lives: 3,
    make: (context) => themed(undefined, undefined, { offset: -300 + context.index * 45 })(context) },
  { id: 'repetition', lab: 'puzzles', title: 'Repetition', purpose: 'Puzzles you missed before, until they stick. Repeats never change ratings.', context: 'review', hints: true, length: 8,
    make: async (context) => {
      const missed = [...new Set(context.profile.attempts.filter((a) => a.family === 'puzzle' && !a.success).map((a) => puzzleId(a.item)))].filter((id) => !context.seen.has(id))
      const puzzles = await loadPuzzles()
      const puzzle = puzzles.find((item) => item.id === missed[context.index % Math.max(1, missed.length)])
      if (!puzzle) return undefined
      context.seen.add(puzzle.id)
      return fromPuzzle(puzzle)
    } },
  { id: 'punish', lab: 'threat', title: 'Punish the mistake', purpose: 'Your opponent just erred. Find the move that makes them pay.', context: 'practice', hints: true, length: 10, make: themed(['hangingPiece', 'fork', 'pin', 'trappedPiece', 'capturingDefender'], 'tactics') },
  { id: 'defense', lab: 'threat', title: 'Spot the danger', purpose: 'Defensive puzzles: stop the threat before you attack.', context: 'practice', hints: true, length: 10, skill: 'defense', make: themed(['defensiveMove', 'equality'], 'defense', { concept: 'defensive-moves' }) },
  { id: 'calculation', lab: 'calculation', title: 'Calculation challenge', purpose: 'Long forcing lines. Calculate to the end before the first move.', context: 'practice', hints: true, length: 8, skill: 'calculation', make: themed(['long', 'veryLong'], 'calculation') },
  { id: 'quiet', lab: 'calculation', title: 'Quiet moves', purpose: 'No check, no capture: find the quiet move that decides.', context: 'practice', hints: true, length: 8, skill: 'positional', make: themed(['quietMove'], 'positional', { concept: 'quiet-moves' }) },
  { id: 'coordinates', lab: 'visualization', title: 'Coordinate trainer', purpose: 'Name squares instantly. Coordinates are hidden.', context: 'lesson', hints: false, length: 20,
    make: async (context) => coordinateExercise(context.seed + context.index, context.index % 2 ? 'b' : context.orientation) },
  { id: 'piece-vision', lab: 'visualization', title: 'Piece vision', purpose: 'See exactly where each piece can go.', context: 'lesson', hints: true, length: 10,
    make: async (context) => pieceMoveExercise(context.seed + context.index) },
  { id: 'values', lab: 'visualization', title: 'Best capture', purpose: 'Count material before you capture.', context: 'lesson', hints: true, length: 10,
    make: async (context) => bestCaptureExercise(context.seed + context.index) },
  { id: 'mates', lab: 'checkmates', title: 'Mating patterns', purpose: 'Mates in one to three from real games.', context: 'practice', hints: true, length: 10, skill: 'checkmates', make: themed(['mateIn1', 'mateIn2', 'mateIn3'], 'checkmates') },
  { id: 'back-rank', lab: 'checkmates', title: 'Back-rank weakness', purpose: 'Exploit a boxed-in king, and learn to avoid one.', context: 'practice', hints: true, length: 8, skill: 'checkmates', make: themed(['backRankMate'], 'checkmates', { concept: 'back-rank' }) },
  { id: 'endgame-technique', lab: 'endgame', title: 'Endgame technique', purpose: 'Pawn, rook and minor-piece endgames from real games.', context: 'practice', hints: true, length: 10, skill: 'endgames', make: themed(['pawnEndgame', 'rookEndgame', 'bishopEndgame', 'knightEndgame', 'queenEndgame'], 'endgames') },
  { id: 'tablebase', lab: 'endgame', title: 'Theoretical positions', purpose: 'Key positions checked against the Syzygy tablebase. Every winning move counts.', context: 'lesson', hints: true, length: 10,
    make: async (context) => {
      const endgames = await loadEndgames()
      return fromEndgame(endgames[context.index % endgames.length], 'basic-mates')
    } },
  { id: 'attack', lab: 'strategy', title: 'Attack the king', purpose: 'Kingside attacks and exposed kings.', context: 'practice', hints: true, length: 8, skill: 'middlegame', make: themed(['kingsideAttack', 'exposedKing', 'attackingF2F7'], 'middlegame', { concept: 'king-attack' }) },
]

export const familyById = new Map(families.map((family) => [family.id, family]))

/** Puzzle themes that measure each skill (they match puzzleSkills, so every result counts for that skill). */
const checkThemes: Partial<Record<Skill, string[]>> = {
  tactics: [], checkmates: ['mateIn1', 'mateIn2', 'mateIn3', 'mateIn4'], calculation: ['long', 'veryLong', 'mateIn3', 'mateIn4'],
  defense: ['defensiveMove', 'equality'], openings: ['opening'], middlegame: ['middlegame', 'kingsideAttack', 'exposedKing'],
  positional: ['quietMove', 'advancedPawn', 'zugzwang'], endgames: ['pawnEndgame', 'rookEndgame', 'bishopEndgame', 'knightEndgame', 'queenEndgame'],
}
export const SKILL_CHECK_LENGTH = 8

/**
 * A short skill assessment: fresh puzzles, no hints, one wrong move ends the item. Each puzzle targets the running
 * estimate for that skill (it moves up after a solve and down after a miss), so 8 items pin the level down quickly.
 */
export function skillCheck(skill: Skill): Family | undefined {
  const themes = checkThemes[skill]
  if (!themes) return undefined
  return { id: 'check-' + skill, lab: 'puzzles', title: 'Skill check: ' + skillNames[skill].toLowerCase(), purpose: 'Eight fresh puzzles that measure one skill.', context: 'assessment', hints: false,
    length: SKILL_CHECK_LENGTH, skill,
    make: async (context) => {
      const puzzles = await loadPuzzles()
      const estimate = context.profile.skills[skill].history.at(-1)?.rating ?? context.profile.puzzle.rating ?? currentLevel(context.profile)
      const puzzle = pickPuzzle(puzzles, { themes: themes.length ? themes : undefined, target: estimate, exclude: seenPuzzles(context), seed: context.seed + context.index })
      if (!puzzle) return undefined
      context.seen.add(puzzle.id)
      return fromPuzzle(puzzle)
    } }
}

/** Practice for one concept, by stage. Mastery and retention tests use fresh items and allow no hints. */
export function conceptFamily(conceptId: string, stage: 'guided' | 'independent' | 'mastery' | 'retention'): Family | undefined {
  const concept = conceptById.get(conceptId)
  if (!concept) return undefined
  const test = stage === 'mastery' || stage === 'retention'
  const practice = concept.practice
  const length = stage === 'guided' ? 3 : stage === 'independent' ? 5 : stage === 'mastery' ? 5 : 3
  const make = 'themes' in practice
    ? themed(practice.themes, concept.skills[0], { concept: concept.id, offset: stage === 'guided' ? -150 : stage === 'independent' ? -50 : 0,
      // Lichess tags loosely ("opening" only means early in the game), so a lesson that is not about mating never
      // shows a mate under its title.
      allow: (puzzle) => puzzle.rating <= (practice.maxRating ?? Infinity) && (concept.skills.includes('checkmates') || !isMate(puzzle)) })
    : practice.generator === 'coordinates' ? async (context: FamilyContext) => ({ ...coordinateExercise(context.seed + context.index, context.orientation), concept: concept.id })
    : practice.generator === 'piece-moves' ? async (context: FamilyContext) => pieceMoveExercise(context.seed + context.index)
    : practice.generator === 'best-capture' ? async (context: FamilyContext) => bestCaptureExercise(context.seed + context.index)
    : practice.generator === 'mate-in-one' ? async (context: FamilyContext) => {
      const puzzles = await loadPuzzles()
      const pool = puzzles.filter((p) => p.themes.includes('mateIn1') && p.rating < 1100 && !context.seen.has(p.id))
      const puzzle = pool[(context.seed + context.index * 7) % pool.length]
      context.seen.add(puzzle.id)
      return fromPuzzle(puzzle, concept.id)
    }
    : async (context: FamilyContext) => {
      const endgames = (await loadEndgames()).filter((e) => practice.endgames?.includes(e.title))
      return fromEndgame(endgames[context.index % endgames.length], concept.id)
    }
  return { id: 'concept:' + concept.id + ':' + stage, lab: 'puzzles', title: concept.title, purpose: concept.summary, context: test ? 'assessment' : stage === 'guided' ? 'lesson' : 'practice',
    hints: !test, length, make }
}
