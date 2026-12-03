/**
 * Every learning action is an immutable event. Ratings, mastery, records, Chess DNA and recommendations are
 * projections over these events, so a backup of the events is a backup of the player's whole history.
 */

export const skills = ['tactics', 'checkmates', 'calculation', 'defense', 'openings', 'middlegame', 'strategy',
  'positional', 'endgames', 'visualization'] as const
export type Skill = typeof skills[number]

/** Where an attempt happened decides whether it may count as rating evidence. */
export type AttemptContext = 'rated' | 'practice' | 'assessment' | 'review' | 'lesson'

export interface AttemptEvent {
  type: 'attempt'
  id: string
  at: number
  /** Stable key of the exercise, e.g. `puzzle:00008`. The first attempt at an item is the only one that counts. */
  item: string
  context: AttemptContext
  /** Training family, e.g. `puzzle`, `find-threat`, `board-memory`. */
  family: string
  concept?: string
  skills: Skill[]
  themes?: string[]
  /** Elo-scale difficulty of the item, when known. */
  difficulty?: number
  difficultyRd?: number
  success: boolean
  /** Highest hint level used (0 = none). Any hint makes the attempt assisted. */
  hints: number
  revealed: boolean
  ms?: number
  /** Teaching method used before this attempt, for teaching experiments. */
  method?: TeachingMethod
  /** 2 on puzzle attempts recorded once puzzles started at the right position (Beta 0.1.3). See `counts`. */
  v?: 2
}

/** Puzzle attempts are stamped `v: 2` when recorded. */
export const stamp = <T extends { type: string; item?: string }>(event: T): T =>
  event.type === 'attempt' && event.item?.startsWith('puzzle:') ? { ...event, v: 2 } : event

/**
 * Whether an event counts as evidence. Before Beta 0.1.3 every puzzle opened one move late, with its answer already
 * played, so those attempts measured nothing. They stay saved (and in backups) but no rating or statistic uses them.
 */
export const counts = (event: LearningEvent) => !(event.type === 'attempt' && event.item.startsWith('puzzle:') && event.v !== 2)

export const teachingMethods = ['explanation', 'visual', 'guided', 'comparison', 'repetition', 'play-it-out'] as const
export type TeachingMethod = typeof teachingMethods[number]

export type GameMode = 'placement' | 'rated' | 'casual' | 'coach' | 'challenge' | 'custom' | 'scenario' | 'second-chance'
export type BotStyle = 'balanced' | 'attacker' | 'defender' | 'strategist' | 'endgame' | 'unpredictable' | 'mirror' | 'counter'

export interface GameMistake {
  ply: number
  fen: string
  played: string
  best: string
  bestLine: string[]
  loss: number
  grade: 'inaccuracy' | 'mistake' | 'blunder' | 'miss'
  motif?: string
}

export interface GameEvent {
  type: 'game'
  id: string
  at: number
  mode: GameMode
  /** Only rated, unassisted games against a known level change the playing Elo. */
  rated: boolean
  assisted: boolean
  level: number
  style: BotStyle
  color: 'w' | 'b'
  /** From the player's side: 1 win, 0.5 draw, 0 loss. */
  result: 1 | 0.5 | 0
  termination: string
  startFen: string
  /** UCI moves from the start position. */
  moves: string[]
  scenario?: string
  /** Filled in by review; absent until the game is analyzed. */
  review?: GameReview
}

export interface GameReview {
  depth: number
  counts: Record<string, number>
  /** Average expected-points loss per player move, 0 to 1. */
  averageLoss: number
  accuracy: number
  mistakes: GameMistake[]
  /** Opportunities and misses per verified motif, for weakness normalization. */
  motifs: Record<string, { found: number; missed: number }>
  /** Style evidence for Chess DNA. */
  style: { captures: number; checks: number; sacrifices: number; quiet: number; castledBy?: number; pawnStorms: number; trades: number; moves: number; endgameMoves: number }
}

export type ConceptStage = 'learn' | 'guided' | 'independent' | 'mastery' | 'retention' | 'transfer'
export interface ConceptEvent {
  type: 'concept'
  id: string
  at: number
  concept: string
  stage: ConceptStage
  success: boolean
  /** Correct and total items, for mastery and retention tests. */
  score?: [number, number]
}

export type PlacementMethod = 'games' | 'import' | 'known' | 'beginner' | 'skip'
export interface PlacementEvent {
  type: 'placement'
  id: string
  at: number
  method: PlacementMethod
  /** A prior for the playing rating with its uncertainty; never a measured result by itself. */
  rating: number
  rd: number
  note?: string
}

export interface MistakeEvent {
  type: 'mistake'
  id: string
  at: number
  fen: string
  played: string
  best: string
  bestLine: string[]
  concept?: string
  motif?: string
  game?: string
}

/** Practice of a saved mistake; schedules the next spaced review. */
export interface ReviewEvent {
  type: 'review'
  id: string
  at: number
  card: string
  success: boolean
}

export interface ImportedGameEvent {
  type: 'imported'
  id: string
  at: number
  provider: 'chesscom' | 'lichess'
  url: string
  pgn: string
  player: 'w' | 'b'
  playerRating?: number
  opponentRating?: number
  speed: string
  result: 1 | 0.5 | 0
  endedAt: number
  review?: GameReview
}

export type LearningEvent = AttemptEvent | GameEvent | ConceptEvent | PlacementEvent | MistakeEvent | ReviewEvent | ImportedGameEvent

export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8)

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null
const num = (value: unknown, min: number, max: number) => typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max
const str = (value: unknown, max = 200) => typeof value === 'string' && value.length > 0 && value.length <= max
const DAY = 86_400_000

/**
 * Strict decoder for stored or imported events. Malformed, tampered or impossible records are dropped instead of
 * corrupting the profile: future timestamps, out-of-range difficulties, unknown skills and impossible scores.
 */
export function decodeEvent(raw: unknown, now = Date.now()): LearningEvent | null {
  if (!isObject(raw) || !str(raw.id, 64) || !num(raw.at, 1_500_000_000_000, now + DAY)) return null
  switch (raw.type) {
    case 'attempt': {
      if (!str(raw.item) || !str(raw.family, 40) || typeof raw.success !== 'boolean' || !num(raw.hints, 0, 10)
        || typeof raw.revealed !== 'boolean' || !Array.isArray(raw.skills)) return null
      if (!['rated', 'practice', 'assessment', 'review', 'lesson'].includes(raw.context as string)) return null
      if (!raw.skills.every((skill) => (skills as readonly unknown[]).includes(skill))) return null
      if (raw.difficulty !== undefined && !num(raw.difficulty, 100, 3300)) return null
      if (raw.difficultyRd !== undefined && !num(raw.difficultyRd, 30, 350)) return null
      if (raw.method !== undefined && !(teachingMethods as readonly unknown[]).includes(raw.method)) return null
      if (raw.v !== undefined && raw.v !== 2) return null
      return raw as unknown as AttemptEvent
    }
    case 'game':
      if (![0, 0.5, 1].includes(raw.result as number) || !num(raw.level, 100, 3200) || !Array.isArray(raw.moves)
        || typeof raw.rated !== 'boolean' || typeof raw.assisted !== 'boolean' || !str(raw.startFen, 100)) return null
      return raw as unknown as GameEvent
    case 'concept':
      if (!str(raw.concept, 60) || typeof raw.success !== 'boolean'
        || !['learn', 'guided', 'independent', 'mastery', 'retention', 'transfer'].includes(raw.stage as string)) return null
      if (raw.score !== undefined && !(Array.isArray(raw.score) && num(raw.score[1], 1, 100) && num(raw.score[0], 0, raw.score[1] as number))) return null
      return raw as unknown as ConceptEvent
    case 'placement':
      if (!num(raw.rating, 100, 3000) || !num(raw.rd, 45, 350)
        || !['games', 'import', 'known', 'beginner', 'skip'].includes(raw.method as string)) return null
      return raw as unknown as PlacementEvent
    case 'mistake':
      return str(raw.fen, 100) && str(raw.best, 6) && str(raw.played, 6) && Array.isArray(raw.bestLine) ? raw as unknown as MistakeEvent : null
    case 'review':
      return str(raw.card) && typeof raw.success === 'boolean' ? raw as unknown as ReviewEvent : null
    case 'imported':
      return str(raw.pgn, 100_000) && (raw.player === 'w' || raw.player === 'b') && [0, 0.5, 1].includes(raw.result as number)
        ? raw as unknown as ImportedGameEvent : null
    default:
      return null
  }
}
