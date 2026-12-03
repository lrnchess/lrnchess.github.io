import { Chess } from 'chess.js'
import type { Move } from 'chess.js'
import type { GameEvent, ImportedGameEvent } from './events.ts'
import { wilson } from './adaptive.ts'

/**
 * Chess DNA: style preferences measured from the player's own moves, each with an honest interval. These describe
 * what the player tends to do, not how good they are, and they never lock anyone into a style.
 */
export interface Trait { id: string; title: string; low: string; high: string; count: number; total: number; rate: number; lowBound: number; highBound: number; unit: string }
export interface Dna { games: number; moves: number; traits: Trait[]; enough: boolean }

export const DNA_MIN_GAMES = 5
const values: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }

export function gameMoves(game: GameEvent | ImportedGameEvent): { moves: Move[]; color: 'w' | 'b' } | null {
  const chess = new Chess()
  try {
    if (game.type === 'imported') chess.loadPgn(game.pgn)
    else {
      if (game.startFen !== 'startpos' && game.startFen !== chess.fen()) chess.load(game.startFen)
      for (const uci of game.moves) chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
    }
  } catch { return null }
  return { moves: chess.history({ verbose: true }), color: game.type === 'imported' ? game.player : game.color }
}

export function chessDna(games: (GameEvent | ImportedGameEvent)[]): Dna {
  let moves = 0, forcing = 0, quiet = 0, pawn = 0, trades = 0, captures = 0, earlyQueen = 0, castledEarly = 0, endgames = 0, counted = 0
  const firstMoves = new Set<string>()
  for (const game of games) {
    const parsed = gameMoves(game)
    if (!parsed) continue
    counted += 1
    const mine = parsed.moves
    let castled = false, queenEarly = false, reachedEndgame = false
    mine.forEach((move, index) => {
      const ply = index + 1
      const board = move.after.split(' ')[0]
      const heavy = [...board].filter((c) => /[nbrqNBRQ]/.test(c)).length
      if (heavy <= 6) reachedEndgame = true
      if (move.color !== parsed.color) return
      moves += 1
      if (move.san.includes('+') || move.captured) forcing += 1
      else quiet += 1
      if (move.piece === 'p') pawn += 1
      if (move.captured) {
        captures += 1
        if (values[move.captured] === values[move.piece] && move.piece !== 'p') trades += 1
      }
      if (ply <= 16 && (move.flags.includes('k') || move.flags.includes('q'))) castled = true
      if (ply <= 10 && move.piece === 'q') queenEarly = true
      if (moves === 1 || ply <= 2) firstMoves.add(move.san)
    })
    if (castled) castledEarly += 1
    if (queenEarly) earlyQueen += 1
    if (reachedEndgame) endgames += 1
  }
  const trait = (id: string, title: string, low: string, high: string, count: number, total: number, unit: string): Trait => {
    const interval = wilson(count, total)
    return { id, title, low, high, count, total, rate: interval.rate, lowBound: interval.low, highBound: interval.high, unit }
  }
  return {
    games: counted, moves, enough: counted >= DNA_MIN_GAMES,
    traits: [
      trait('aggression', 'Forcing play', 'Quiet, patient', 'Checks and captures', forcing, moves, 'of your moves are checks or captures'),
      trait('trading', 'Trading', 'Keeps pieces on', 'Simplifies', trades, Math.max(captures, 1), 'of your captures are like-for-like trades'),
      trait('pawns', 'Pawn play', 'Piece play', 'Pawn play', pawn, moves, 'of your moves are pawn moves'),
      trait('safety', 'King safety', 'King stays central', 'Castles early', castledEarly, counted, 'of games you castled within your first 8 moves'),
      trait('risk', 'Early risks', 'Solid development', 'Early queen trips', earlyQueen, counted, 'of games your queen moved in the first 5 moves'),
      trait('endgames', 'Endgame appetite', 'Decided early', 'Reaches endgames', endgames, counted, 'of games reached an endgame'),
      trait('variety', 'Opening variety', 'One main opening', 'Many openings', Math.min(firstMoves.size, counted), counted, 'distinct first moves across your games'),
    ],
  }
}
