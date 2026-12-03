import { Chess } from 'chess.js'
import type { Move } from 'chess.js'
import type { GameMistake, GameReview } from '../../core/events.ts'
import type { AnalysisResult } from '../../engine/types.ts'
import { terminalScore } from '../../engine/position.ts'
import { classifyMove } from '../../feedback/classifyMove.ts'
import { inBook } from '../../feedback/evidence.ts'
import { detectTactic, foundAlternative } from '../../feedback/tactics.ts'
import type { MoveFeedback } from '../../feedback/types.ts'

export interface ReviewedMove { ply: number; move: Move; feedback: MoveFeedback; mine: boolean }
export const REVIEW_DEPTH = 12
const values: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }
const nonPawnMaterial = (chess: Chess) => chess.board().flat().reduce((sum, piece) => sum + (piece && piece.type !== 'p' ? values[piece.type] : 0), 0)

/**
 * Analyses every position of a game with Stockfish, classifies the player's moves with the shared classifier,
 * and records verified tactic motifs the player found or missed. Positions without a complete analysis stay unrated.
 */
export async function analyzeGame(moves: Move[], color: 'w' | 'b', analyze: (fen: string) => Promise<AnalysisResult>,
  onProgress?: (done: number, total: number) => void, signal?: AbortSignal, book?: Record<string, string[]>, estimatedElo?: number): Promise<{ review: GameReview; moves: ReviewedMove[] }> {
  const fens = [moves[0]?.before ?? new Chess().fen(), ...moves.map((move) => move.after)]
  const analyses: (AnalysisResult | undefined)[] = []
  for (let index = 0; index < fens.length; index++) {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError')
    const chess = new Chess(fens[index])
    analyses.push(chess.isGameOver() ? undefined : await analyze(fens[index]).catch(() => undefined))
    onProgress?.(index + 1, fens.length)
  }

  const reviewed: ReviewedMove[] = []
  const mistakes: GameMistake[] = []
  const motifs: GameReview['motifs'] = {}
  const counts: Record<string, number> = {}
  const style = { captures: 0, checks: 0, sacrifices: 0, quiet: 0, castledBy: undefined as number | undefined, pawnStorms: 0, trades: 0, moves: 0, endgameMoves: 0 }
  let lossSum = 0, lossCount = 0

  moves.forEach((move, ply) => {
    const mine = move.color === color
    const before = analyses[ply]
    const afterGame = new Chess(move.after)
    const feedback = classifyMove({ record: { id: ply, move, terminal: terminalScore(afterGame) }, depth: REVIEW_DEPTH, before, after: analyses[ply + 1],
      estimatedElo, verifyOpening: (played) => inBook(book, played) })
    reviewed.push({ ply, move, feedback, mine })
    if (!mine) return

    counts[feedback.classification] = (counts[feedback.classification] ?? 0) + 1
    style.moves += 1
    if (move.captured) style.captures += 1
    if (move.san.includes('+')) style.checks += 1
    if (!move.captured && !move.san.includes('+')) style.quiet += 1
    if ((move.isKingsideCastle() || move.isQueensideCastle()) && style.castledBy === undefined) style.castledBy = Math.floor(ply / 2) + 1
    if (feedback.classification === 'brilliant') style.sacrifices += 1
    const next = moves[ply + 1]
    if (move.captured && next?.captured && next.to === move.to) style.trades += 1
    if (nonPawnMaterial(new Chess(move.before)) <= 26) style.endgameMoves += 1
    if (move.piece === 'p') {
      const enemyKing = new Chess(move.before).findPiece({ type: 'k', color: color === 'w' ? 'b' : 'w' })[0]
      const rank = Number(move.to[1])
      const advanced = color === 'w' ? rank >= 5 : rank <= 4
      if (enemyKing && advanced && Math.abs(move.to.charCodeAt(0) - enemyKing.charCodeAt(0)) <= 1) style.pawnStorms += 1
    }

    if (feedback.comparison) { lossSum += Math.max(0, feedback.comparison.loss); lossCount += 1 }
    if (before) {
      const motif = detectTactic(move.before, before, color)
      if (motif) {
        const entry = motifs[motif.kind] ?? { found: 0, missed: 0 }
        if (foundAlternative(before, move.lan, color)) entry.found += 1; else entry.missed += 1
        motifs[motif.kind] = entry
      }
      if (['inaccuracy', 'mistake', 'blunder', 'miss'].includes(feedback.classification) && feedback.comparison) {
        mistakes.push({ ply, fen: move.before, played: move.lan, best: feedback.comparison.bestUci, bestLine: before.lines[0]?.steps.slice(0, 6).map((step) => step.uci) ?? [],
          loss: Math.round(feedback.comparison.loss * 1000) / 1000, grade: feedback.classification as GameMistake['grade'], motif: motif && !foundAlternative(before, move.lan, color) ? motif.kind : undefined })
      }
    }
  })

  const averageLoss = lossCount ? lossSum / lossCount : 0
  // Accuracy: the share of expected points kept per move, measured only over moves with a complete comparison.
  const accuracy = lossCount ? Math.round((1 - averageLoss) * 1000) / 10 : 0
  return { review: { depth: REVIEW_DEPTH, counts, averageLoss, accuracy, mistakes, motifs, style }, moves: reviewed }
}

/** Rebuilds the verbose move list of a stored game. */
export function movesFrom(startFen: string | undefined, uci: string[] | undefined, pgn?: string): Move[] | null {
  const chess = new Chess()
  try {
    if (pgn) chess.loadPgn(pgn)
    else {
      if (startFen) chess.load(startFen)
      for (const move of uci ?? []) chess.move({ from: move.slice(0, 2), to: move.slice(2, 4), promotion: move[4] })
    }
  } catch { return null }
  return chess.history({ verbose: true })
}
