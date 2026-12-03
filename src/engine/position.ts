import { Chess } from 'chess.js'
import type { AnalysisResult, EvaluationScore, VariationStep } from './types.ts'

export function terminalScore(game: Chess): EvaluationScore | null {
  if (game.isCheckmate()) {
    return { kind: 'mate', winner: game.turn() === 'w' ? 'black' : 'white', moves: 0 }
  }
  return game.isDraw() ? { kind: 'cp', centipawns: 0 } : null
}

export function approximateEvaluation(fen: string, game: Chess, warning: string): AnalysisResult {
  const values = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 }
  let centipawns = 0
  for (const rank of game.board()) {
    for (const piece of rank) {
      if (piece) centipawns += values[piece.type] * (piece.color === 'w' ? 1 : -1)
    }
  }
  return {
    fen, reachedDepth: 0, bestMove: null, lines: [],
    source: 'approximate', warning, score: { kind: 'cp', centipawns },
  }
}

export function replayVariation(fen: string, moves: string[]): VariationStep[] {
  const game = new Chess(fen)
  return moves.map((uci) => {
    const move = game.move({
      from: uci.slice(0, 2),
      to: uci.slice(2, 4),
      promotion: uci[4],
    })
    return { uci, san: move.san, fen: move.after }
  })
}

/** One plain sentence for players who do not read engine numbers. */
export function describeScore(score: EvaluationScore) {
  if (score.kind === 'mate') return (score.winner === 'white' ? 'White' : 'Black') + (score.moves ? ' mates in ' + score.moves : ' has checkmated')
  const size = Math.abs(score.centipawns)
  if (size < 35) return 'The position is about equal'
  const side = score.centipawns > 0 ? 'White' : 'Black'
  return side + (size < 100 ? ' is slightly better' : size < 300 ? ' is better' : ' is winning')
}
