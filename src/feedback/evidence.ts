import type { Move } from 'chess.js'
import type { AnalysisLine, AnalysisResult, EvaluationScore, Side } from '../engine/types.ts'

const values = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 }

function materialBalance(fen: string, side: Move['color']) {
  return [...fen.split(' ')[0]].reduce((balance, symbol) => {
    const piece = symbol.toLowerCase() as keyof typeof values
    const color = symbol === piece ? 'b' : 'w'
    return balance + (values[piece] ?? 0) * (color === side ? 1 : -1)
  }, 0)
}

export function scoreFor(score: EvaluationScore, side: Side) {
  return score.kind === 'cp' ? score.centipawns * (side === 'white' ? 1 : -1)
    : score.winner === side ? Infinity : -Infinity
}

export function matingLine(line: AnalysisLine, side: Side) {
  return line.score.kind === 'mate' && line.score.winner === side &&
    line.steps.length >= 2 * line.score.moves && Boolean(line.steps.at(-1)?.san.endsWith('#'))
}

export function sacrificeLine(move: Move, after: AnalysisResult, side: Side, minimum: number) {
  if (values[move.piece] < values.n) return undefined
  const original = materialBalance(move.before, move.color)
  return after.lines.find(line => {
    const [reply, continuation] = line.steps
    if (!reply || !continuation || reply.uci.slice(2, 4) !== move.to) return false
    if (original - materialBalance(reply.fen, move.color) < minimum) return false
    if (after.score.kind === 'mate') {
      return line.score.kind === 'mate' && line.score.winner === side && line.score.moves <= after.score.moves + 1 &&
        matingLine(line, side) && (original - materialBalance(continuation.fen, move.color) >= minimum ||
          (line.steps.length >= 4 && continuation.san.endsWith('+')))
    }
    return after.score.kind === 'cp' && line.score.kind === 'cp' &&
      scoreFor(line.score, side) <= scoreFor(after.score, side) + 35 &&
      line.steps.length >= 4 && original - materialBalance(continuation.fen, move.color) >= minimum
  })
}

/** True when the move is one of the named Lichess opening lines (CC0) from this position: verified theory, not a guess. */
export function inBook(book: Record<string, string[]> | undefined, move: Move) {
  return Boolean(book?.[move.before.split(' ').slice(0, 4).join(' ')]?.includes(move.lan))
}

export function completeAnalysis(result: AnalysisResult | undefined, fen: string, depth: number): result is AnalysisResult {
  return result?.fen === fen && result.source === 'stockfish' && result.reachedDepth === depth
    && Boolean(result.bestMove && result.lines[0]?.steps[0]?.uci === result.bestMove)
}

export function secondBestLine(result: AnalysisResult): AnalysisLine | undefined {
  const alternative = result.lines.find((line) => line.rank === 2)
  return alternative?.steps[0]?.uci !== result.bestMove ? alternative : undefined
}

