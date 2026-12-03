import type { PieceSymbol } from 'chess.js'
import { pieceNames } from '../core/explain.ts'

export interface WarningInput {
  /** Expected points for the player before and after the move (0 to 1, from Stockfish at the same depth). */
  before: number
  after: number
  /** The move lets the opponent force checkmate (and the player was not already being mated). */
  allowsMate: boolean
  /** The opponent's best answer, and what it captures. */
  reply?: { san: string; captured?: PieceSymbol }
  /** Smallest drop worth a word, from the coach's assistance level. */
  warnAt: number
  /** The player's moves since the last warning. */
  sinceLast: number
}

/** A blunder this size is always worth a word, whatever happened just before. */
export const BLUNDER = 0.35
/** After a warning, the coach lets this many moves pass before warning about a smaller mistake again. */
export const QUIET_MOVES = 2

/**
 * Whether the coach interrupts, and what it says. Small slips pass, a decided game is not nagged, and after one warning
 * the coach stays quiet for a couple of moves unless the move is a real blunder. The words say what actually happens.
 */
export function coachWarning({ before, after, allowsMate, reply, warnAt, sinceLast }: WarningInput): string | null {
  const loss = before - after
  if (!allowsMate && loss < BLUNDER) {
    if (loss < warnAt || before < 0.12 || before > 0.88 || sinceLast < QUIET_MOVES) return null
  }
  const what = allowsMate ? 'this lets your opponent force checkmate' + (reply ? ', starting with ' + reply.san : '')
    : reply?.captured ? 'your opponent can win your ' + pieceNames[reply.captured] + ' with ' + reply.san
    : 'your opponent gets a strong answer' + (reply ? ': ' + reply.san : '')
  return 'Careful: ' + what + '. Want to take it back?'
}
