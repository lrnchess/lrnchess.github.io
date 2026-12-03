import { MAX_MULTI_PV } from './types.ts'
import type { EvaluationScore, Side } from './types.ts'

export interface UciVariation {
  depth: number
  rank: number
  score: EvaluationScore
  moves: string[]
  bound?: 'lowerbound' | 'upperbound'
}

const movePattern = /^[a-h][1-8][a-h][1-8][qrbn]?$/

export function normalizeScore(kind: 'cp' | 'mate', value: number, turn: Side): EvaluationScore {
  if (kind === 'cp') {
    return { kind: 'cp', centipawns: turn === 'white' || value === 0 ? value : -value }
  }
  const winner = value > 0 ? turn : turn === 'white' ? 'black' : 'white'
  return { kind: 'mate', winner, moves: Math.abs(value) }
}

export function parseInfo(line: string, turn: Side): UciVariation | null {
  if (!line.startsWith('info ') || line.startsWith('info string ')) return null
  const depth = /(?:^|\s)depth (\d+)(?=\s|$)/.exec(line)
  const rank = /(?:^|\s)multipv (\d+)(?=\s|$)/.exec(line)
  const score = /(?:^|\s)score (cp|mate) (-?\d+)(?: (lowerbound|upperbound))?(?=\s|$)/.exec(line)
  const pv = /(?:^|\s)pv (.+)$/.exec(line)
  if (!depth || !score || !pv) return null

  const moves = pv[1].trim().split(/\s+/)
  if (!moves.every((move) => movePattern.test(move))) return null
  return {
    depth: Number(depth[1]),
    rank: rank ? Number(rank[1]) : 1,
    score: normalizeScore(score[1] === 'cp' ? 'cp' : 'mate', Number(score[2]), turn),
    moves,
    bound: score[3] === 'lowerbound' || score[3] === 'upperbound' ? score[3] : undefined,
  }
}

export function parseBestMove(line: string): string | null | undefined {
  if (!line.startsWith('bestmove ')) return undefined
  const move = line.split(/\s+/)[1]
  return movePattern.test(move) ? move : null
}

export class Variations {
  private readonly iterations = new Map<number, Map<number, UciVariation>>()

  add(line: UciVariation) {
    if (line.bound || line.rank < 1 || line.rank > MAX_MULTI_PV) return
    const iteration = this.iterations.get(line.depth) ?? new Map<number, UciVariation>()
    iteration.set(line.rank, line)
    this.iterations.set(line.depth, iteration)
  }

  getBest(bestMove: string, count: number): UciVariation[] {
    const candidates = [...this.iterations.entries()].sort(([a], [b]) => b - a)
    for (const [, lines] of candidates) {
      const ordered = [...lines.values()].sort((a, b) => a.rank - b.rank)
      if (ordered.length === count && ordered[0].moves[0] === bestMove) return ordered
    }
    return []
  }
}
