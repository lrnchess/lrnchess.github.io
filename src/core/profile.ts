import type { AttemptEvent, ConceptEvent, GameEvent, LearningEvent, MistakeEvent, PlacementEvent, ReviewEvent, Skill } from './events.ts'
import { skills } from './events.ts'
import { summarize } from './rating.ts'
import type { Evidence, RatingSummary } from './rating.ts'
import { ENGINE_RD, EXERCISE_RD, GAMES_MIN, PUZZLE_MIN, PUZZLE_RD, SKILL_MIN } from './skills.ts'

/** The first attempt at each item; later repeats never count, so replaying known exercises cannot move a rating. */
export function firstAttempts(attempts: AttemptEvent[]) {
  const seen = new Set<string>()
  const result: AttemptEvent[] = []
  for (const attempt of [...attempts].sort((a, b) => a.at - b.at)) {
    if (seen.has(attempt.item)) continue
    seen.add(attempt.item)
    result.push(attempt)
  }
  return result
}

/** Counted rating evidence: first attempts, unassisted, with a known difficulty, outside lessons. */
export function ratedAttempts(attempts: AttemptEvent[]) {
  return firstAttempts(attempts).filter((attempt) => attempt.difficulty !== undefined && attempt.hints === 0
    && !attempt.revealed && attempt.context !== 'lesson')
}

const attemptEvidence = (attempt: AttemptEvent): Evidence => ({
  at: attempt.at, opponent: attempt.difficulty!, opponentRd: attempt.difficultyRd ?? (attempt.family === 'puzzle' ? PUZZLE_RD : EXERCISE_RD),
  score: attempt.success ? 1 : 0,
})

/** Only rated, unassisted games change the playing Elo. Learning activity never does. */
export const ratedGames = (games: GameEvent[]) => games.filter((game) => game.rated && !game.assisted)

/** The latest placement sets the starting estimate. With none, a cautious 800 with maximum uncertainty is used. */
export function startingPoint(placements: PlacementEvent[]) {
  const latest = [...placements].sort((a, b) => b.at - a.at)[0]
  return latest ? { rating: latest.rating, rd: latest.rd, method: latest.method } : { rating: 800, rd: 350, method: undefined }
}

export interface ConceptProgress {
  concept: string
  stages: Partial<Record<ConceptEvent['stage'], number>>
  mastered: boolean
  masteredAt?: number
  /** Last successful mastery or retention test. */
  lastProof?: number
  retentionFailures: number
  /** Successful retention checks since mastery; drives the growing review interval. */
  retentionStreak: number
  attempts: number
  successes: number
  lastActivity?: number
}

export function conceptProgress(events: ConceptEvent[], attempts: AttemptEvent[]) {
  const map = new Map<string, ConceptProgress>()
  const get = (concept: string) => {
    let entry = map.get(concept)
    if (!entry) map.set(concept, entry = { concept, stages: {}, mastered: false, retentionFailures: 0, retentionStreak: 0, attempts: 0, successes: 0 })
    return entry
  }
  for (const event of [...events].sort((a, b) => a.at - b.at)) {
    const entry = get(event.concept)
    if (event.success) entry.stages[event.stage] = (entry.stages[event.stage] ?? 0) + 1
    entry.lastActivity = event.at
    if (event.stage === 'mastery' && event.success) {
      entry.mastered = true
      entry.masteredAt ??= event.at
      entry.lastProof = event.at
      entry.retentionStreak = 0
    }
    if (event.stage === 'retention') {
      if (event.success) { entry.lastProof = event.at; entry.retentionStreak += 1 }
      else { entry.retentionFailures += 1; entry.retentionStreak = 0; entry.lastProof = undefined }
    }
  }
  for (const attempt of attempts) {
    if (!attempt.concept) continue
    const entry = get(attempt.concept)
    entry.attempts += 1
    if (attempt.success && attempt.hints === 0 && !attempt.revealed) entry.successes += 1
    entry.lastActivity = Math.max(entry.lastActivity ?? 0, attempt.at)
  }
  return map
}

/** Retention review intervals after mastery: 3 days, 1 week, 2 weeks, 1 month, 3 months, 6 months. */
const RETENTION_DAYS = [3, 7, 14, 30, 90, 180]
const DAY = 86_400_000

export function retentionDue(progress: ConceptProgress, now: number) {
  if (!progress.mastered) return false
  if (progress.lastProof === undefined) return true
  const days = RETENTION_DAYS[Math.min(progress.retentionStreak, RETENTION_DAYS.length - 1)]
  return now - progress.lastProof >= days * DAY
}

export type ConceptState = 'unassessed' | 'learning' | 'mastered' | 'review'
export function conceptState(progress: ConceptProgress | undefined, now: number): ConceptState {
  if (!progress || (!progress.lastActivity && !progress.mastered)) return 'unassessed'
  if (progress.mastered) return retentionDue(progress, now) ? 'review' : 'mastered'
  return 'learning'
}

/** Spaced review of saved mistakes: 4 hours, 1 day, 3 days, 1 week, 2 weeks, 1 month, 3 months, 6 months. */
export const REVIEW_HOURS = [4, 24, 72, 168, 336, 720, 2160, 4320]
export interface ReviewCard { id: string; mistake: MistakeEvent; step: number; due: number; reviews: number; lapses: number }

export function reviewCards(mistakes: MistakeEvent[], reviews: ReviewEvent[]): ReviewCard[] {
  const cards = new Map(mistakes.map((mistake) => [mistake.id, { id: mistake.id, mistake, step: 0, due: mistake.at + REVIEW_HOURS[0] * 3_600_000, reviews: 0, lapses: 0 }]))
  for (const review of [...reviews].sort((a, b) => a.at - b.at)) {
    const card = cards.get(review.card)
    if (!card) continue
    card.reviews += 1
    if (review.success) card.step = Math.min(card.step + 1, REVIEW_HOURS.length - 1)
    else { card.step = 0; card.lapses += 1 }
    card.due = review.at + REVIEW_HOURS[card.step] * 3_600_000
  }
  return [...cards.values()]
}

export interface Profile {
  playing: RatingSummary
  puzzle: RatingSummary
  skills: Record<Skill, RatingSummary>
  start: ReturnType<typeof startingPoint>
  concepts: Map<string, ConceptProgress>
  cards: ReviewCard[]
  attempts: AttemptEvent[]
  games: GameEvent[]
  /** Share of all attempts that used hints or reveals: a real, measured statistic. */
  assistedShare: number | null
  lastActive?: number
}

/** The single central profile. Pure: the same events always give the same profile. */
export function buildProfile(events: LearningEvent[], now = Date.now()): Profile {
  const attempts = events.filter((event): event is AttemptEvent => event.type === 'attempt')
  const games = events.filter((event): event is GameEvent => event.type === 'game')
  const placements = events.filter((event): event is PlacementEvent => event.type === 'placement')
  const start = startingPoint(placements)

  const gameEvidence = ratedGames(games).map((game): Evidence => ({ at: game.at, opponent: game.level, opponentRd: ENGINE_RD, score: game.result }))
  const playing = summarize(gameEvidence, start.rating, GAMES_MIN, now, start.rd)
  // Only a stated or imported rating is shown before games, as a wide provisional range. Self-descriptions are priors only.
  if (playing.rating === null && (start.method === 'known' || start.method === 'import')) {
    const rating = playing.history.at(-1)?.rating ?? start.rating
    const round10 = (value: number) => Math.round(value / 10) * 10
    Object.assign(playing, { rating, status: 'provisional',
      low: Math.max(100, round10(rating - 2 * playing.rd)), high: Math.min(3000, round10(rating + 2 * playing.rd)) })
  }

  const counted = ratedAttempts(attempts)
  const base = playing.rating ?? start.rating
  const puzzle = summarize(counted.filter((attempt) => attempt.family === 'puzzle').map(attemptEvidence), base, PUZZLE_MIN, now)
  const skillRatings = Object.fromEntries(skills.map((skill) => [skill,
    summarize(counted.filter((attempt) => attempt.skills.includes(skill)).map(attemptEvidence), base, SKILL_MIN, now)])) as Record<Skill, RatingSummary>

  const assisted = attempts.filter((attempt) => attempt.hints > 0 || attempt.revealed).length
  const lastActive = events.reduce<number | undefined>((latest, event) => latest === undefined || event.at > latest ? event.at : latest, undefined)
  return {
    playing, puzzle, skills: skillRatings, start,
    concepts: conceptProgress(events.filter((event): event is ConceptEvent => event.type === 'concept'), attempts),
    cards: reviewCards(events.filter((event): event is MistakeEvent => event.type === 'mistake'),
      events.filter((event): event is ReviewEvent => event.type === 'review')),
    attempts, games,
    assistedShare: attempts.length >= 10 ? assisted / attempts.length : null,
    lastActive,
  }
}
