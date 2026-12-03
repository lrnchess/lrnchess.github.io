import type { EvaluationScore, Side } from '../engine/types.ts'

export function expectedPoints(score: EvaluationScore, side: Side): number {
  if (score.kind === 'mate') return score.winner === side ? 1 : 0
  const cp = side === 'white' ? score.centipawns : -score.centipawns
  return 1 / (1 + Math.exp(-0.00368208 * cp))
}
