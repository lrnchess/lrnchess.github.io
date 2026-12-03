/**
 * The one rating engine behind every Elo-style number in Chess Mastery (playing, puzzle and skill ratings).
 * Glicko-1 (Glickman 1999): each result updates a rating and its rating deviation (RD). RD shrinks as evidence
 * accumulates and grows again with time away, so a returning player's estimate widens instead of staying falsely sure.
 * These are internal practice estimates, not FIDE, Chess.com or Lichess ratings.
 * Reused from Chess Mastery Phase 1 (simulation-tested); the prior may now carry its own RD from placement.
 */
export const RD_MAX = 350
/** RD never drops below this, so new evidence always matters. */
export const RD_MIN = 45
/** Below this RD (about ±200 at 95%), an estimate is labelled established instead of provisional. */
export const ESTABLISHED_RD = 100
export const RATING_FLOOR = 100
export const RATING_CEILING = 3000
/**
 * Once a rating is established, results against items this far below it are skipped, solved or missed alike.
 * They carry almost no information, and skipping both outcomes stops easy-item farming without biasing the estimate.
 */
export const IGNORE_GAP = 400
/** RD growth per day without evidence: about 50 → 250 after a year away. */
const DRIFT = 13
const Q = Math.LN10 / 400
const DAY = 86_400_000

export interface Evidence {
  at: number
  /** Rating of the puzzle, exercise or opponent. */
  opponent: number
  /** How well that rating itself is known: Lichess puzzles ~75, authored exercises and engine levels more. */
  opponentRd: number
  /** 1 win or solve, 0.5 draw, 0 loss or miss. */
  score: number
}
export interface RatingPoint { at: number; rating: number; rd: number }
export type RatingStatus = 'unassessed' | 'provisional' | 'established'
export interface RatingSummary {
  /** Null until enough evidence exists to show a number at all. */
  rating: number | null
  rd: number
  /** 95% range (rating ± 2 RD), rounded to 10. */
  low: number | null
  high: number | null
  status: RatingStatus
  samples: number
  history: RatingPoint[]
  /** Highest rating once the estimate was shown, or null. */
  peak: number | null
}

const clamp = (rating: number) => Math.min(RATING_CEILING, Math.max(RATING_FLOOR, rating))
const g = (rd: number) => 1 / Math.sqrt(1 + 3 * Q * Q * rd * rd / (Math.PI * Math.PI))

/** Widens RD for the time since the last result. */
export function driftRd(rd: number, days: number) {
  return Math.min(RD_MAX, Math.sqrt(rd * rd + DRIFT * DRIFT * Math.max(0, days)))
}

/** Expected score of `rating` against `opponent` (Glicko, accounting for the opponent's uncertainty). */
export function expectedScore(rating: number, opponent: number, opponentRd = 0) {
  return 1 / (1 + 10 ** (-g(opponentRd) * (rating - opponent) / 400))
}

/** Applies evidence in time order, starting from `prior` with maximum uncertainty. `now` widens RD for time since. */
export function rateSeries(evidence: Evidence[], prior: number, now?: number, priorRd = RD_MAX) {
  let rating = clamp(prior), rd = Math.min(RD_MAX, Math.max(RD_MIN, priorRd))
  let last: number | undefined
  const history: RatingPoint[] = []
  for (const item of [...evidence].sort((a, b) => a.at - b.at)) {
    const drifted = last === undefined ? rd : driftRd(rd, (item.at - last) / DAY)
    if (drifted <= ESTABLISHED_RD && item.opponent < rating - IGNORE_GAP) continue
    rd = drifted
    const weight = g(item.opponentRd)
    const expected = expectedScore(rating, item.opponent, item.opponentRd)
    const precision = 1 / (rd * rd) + Q * Q * weight * weight * expected * (1 - expected)
    rating = clamp(rating + Q / precision * weight * (item.score - expected))
    rd = Math.max(RD_MIN, Math.sqrt(1 / precision))
    last = item.at
    history.push({ at: item.at, rating: Math.round(rating), rd: Math.round(rd) })
  }
  if (now !== undefined && last !== undefined) rd = driftRd(rd, (now - last) / DAY)
  return { rating, rd, history }
}

/** Rates the evidence and labels it. No number is shown before `minSamples` results. */
export function summarize(evidence: Evidence[], prior: number, minSamples: number, now?: number, priorRd = RD_MAX): RatingSummary {
  const { rating, rd, history } = rateSeries(evidence, prior, now, priorRd)
  const samples = history.length
  const shown = samples >= minSamples
  const round10 = (value: number) => Math.round(value / 10) * 10
  return {
    rating: shown ? Math.round(rating) : null,
    rd: Math.round(rd),
    low: shown ? round10(clamp(rating - 2 * rd)) : null,
    high: shown ? round10(clamp(rating + 2 * rd)) : null,
    status: !samples ? 'unassessed' : !shown || rd > ESTABLISHED_RD ? 'provisional' : 'established',
    samples, history,
    peak: shown ? Math.max(...history.slice(minSamples - 1).map((point) => point.rating)) : null,
  }
}

export const statusLabel: Record<RatingStatus, string> = {
  unassessed: 'Not assessed', provisional: 'Provisional', established: 'Established',
}
