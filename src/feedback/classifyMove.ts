import type { EvaluationScore, Side } from '../engine/types.ts'
import { completeAnalysis, matingLine, sacrificeLine, scoreFor, secondBestLine } from './evidence.ts'
import { expectedPoints } from './expectedPoints.ts'
import type { Classification, MoveEvidence, MoveFeedback } from './types.ts'

const BEST_TOLERANCE = 0.005
const EPSILON = 1e-9

export function isMissOpportunity(epBefore: number, loss: number) {
  return epBefore >= 0.75 - EPSILON && loss > 0.15 + EPSILON
}

export function unrated(description = 'A complete Stockfish comparison at the same depth is needed.'): MoveFeedback {
  return { classification: 'unrated', description }
}

export function classifyMove(evidence: MoveEvidence): MoveFeedback {
  const { record, depth, before, after, previous } = evidence
  const { move, terminal } = record
  if (!completeAnalysis(before, move.before, depth)
    || (!terminal && !completeAnalysis(after, move.after, depth))) return unrated()

  const side: Side = move.color === 'w' ? 'white' : 'black'
  const afterScore = terminal ?? after!.score
  const epBefore = expectedPoints(before.score, side)
  const epAfter = expectedPoints(afterScore, side)
  const loss = epBefore - epAfter
  const best = before.bestMove === move.lan
  const bestStep = before.lines[0].steps[0]
  const comparison = { before: before.score, after: afterScore, epBefore, epAfter, loss,
    bestSan: bestStep.san, bestUci: bestStep.uci, depth }
  const result = (classification: Classification, description: string): MoveFeedback =>
    ({ classification, description, comparison })
  const winsByMate = (score: EvaluationScore) => score.kind === 'mate' && score.winner === side
  const losesByMate = (score: EvaluationScore) => score.kind === 'mate' && score.winner !== side
  const lostMate = winsByMate(before.score) && !winsByMate(afterScore)
  const allowedMate = !losesByMate(before.score) && losesByMate(afterScore)
  const rootPlayed = before.lines.find((line) => line.steps[0]?.uci === move.lan)
  const second = secondBestLine(before)
  const contradictsMate = (lostMate && rootPlayed && winsByMate(rootPlayed.score))
    || (allowedMate && rootPlayed && !losesByMate(rootPlayed.score))

  if (contradictsMate || (best && loss > 0.05 + EPSILON)) {
    return result('unrated', 'The two searches disagree about the impact of this move.')
  }
  if (lostMate) return result('blunder', 'The position had a forced mate. This move gave it up.')
  if (allowedMate) return result('blunder', 'This move allowed a forced mate that the best alternative avoids.')
  if (evidence.verifyOpening?.(move)) return result('book', 'This move matches verified opening theory.')
  if (after && rootPlayed && loss <= 0.02 + EPSILON && epAfter >= 0.50 - EPSILON) {
    // Skill affects how much material has to be committed, never the soundness checks.
    const elo = evidence.estimatedElo ?? 1600
    const minimum = elo < 1200 ? 190 : elo >= 2000 ? 250 : 220
    const rawBefore = scoreFor(before.score, side)
    const strong = winsByMate(afterScore)
      ? rootPlayed.score.kind === 'mate' && winsByMate(rootPlayed.score) &&
        (before.score.kind !== 'mate' || rootPlayed.score.moves <= before.score.moves + 1) &&
        afterScore.kind === 'mate' && afterScore.moves <= rootPlayed.score.moves
      : Number.isFinite(rawBefore) && rawBefore - scoreFor(rootPlayed.score, side) <= 55 &&
        rawBefore - scoreFor(afterScore, side) <= 75
    if (strong) {
      const offered = sacrificeLine(move, after, side, minimum)
      // When no sacrifice is accepted, reserve this for a quiet key to a unique multi-move forced mate.
      const quietKey = best && second && !winsByMate(second.score) && !move.captured && !move.promotion &&
        !move.isKingsideCastle() && !move.isQueensideCastle() && !move.san.endsWith('+') &&
        afterScore.kind === 'mate' && afterScore.moves >= 2 && matingLine(after.lines[0], side)
      const line = offered ?? (quietKey ? after.lines[0] : undefined)
      if (line) {
        const explanation = offered
          ? winsByMate(afterScore) ? 'Taking the offered piece still allows a forced mate.'
            : 'Stockfish finds a sound continuation even when the opponent takes the offered piece.'
          : 'This quiet move is the only engine candidate that forces a multi-move mate.'
        return { ...result('brilliant', explanation), brilliantLine: line.steps.slice(0, 7) }
      }
    }
  }

  if (best && second && epBefore - expectedPoints(second.score, side) >= 0.15 - EPSILON) {
    return result('great', 'You found the strongest move. The second choice scored at least 15 percentage points lower.')
  }
  if (best && second && winsByMate(before.score) && winsByMate(afterScore) &&
    !winsByMate(second.score) && before.score.kind === 'mate' && before.score.moves > 1) {
    return result('great', 'Only this engine candidate keeps the forced mate at the selected depth.')
  }
  if (best) return result('best', 'Stockfish ranked this move first in the position before you played it.')
  if (Math.abs(loss) <= BEST_TOLERANCE + EPSILON) {
    return result('best', 'This move kept nearly the same expected score as Stockfish’s first choice.')
  }

  if (previous && previous.record.move.after === move.before && previous.record.move.color !== move.color
    && completeAnalysis(previous.before, previous.record.move.before, depth)
    && isMissOpportunity(epBefore, loss)) {
    const opponent = side === 'white' ? 'black' : 'white'
    const opponentLoss = expectedPoints(previous.before.score, opponent) - expectedPoints(before.score, opponent)
    if (opponentLoss > 0.10 + EPSILON) {
      return result('miss', 'The opponent’s previous move gave you an opportunity. Your move gave back much of that advantage.')
    }
  }

  if (loss <= 0.02 + EPSILON) return result('excellent', 'This move kept the evaluation close to the strongest line.')
  if (loss <= 0.05 + EPSILON) return result('good', 'This move gave up a small amount of expected score.')
  if (loss <= 0.10 + EPSILON) return result('inaccuracy', 'This move gave up some expected score. Compare it with the best alternative.')
  if (loss <= 0.20 + EPSILON) return result('mistake', 'This move gave up a substantial amount of expected score.')
  return result('blunder', 'This move reduced your expected score by more than 20 percentage points.')
}
