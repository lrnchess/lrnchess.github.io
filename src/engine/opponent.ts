import { Chess } from 'chess.js'
import type { Move } from 'chess.js'
import type { AnalysisResult, EvaluationScore, AnalysisLine } from '../engine/types.ts'

const value = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 }

// Measured with scripts/calibrate-opponent.mjs. Columns: level, search depth, engine lines, largest apparent loss
// (centipawns) a non-best move may have, and sampling temperature. Shallow searches make weaker levels miss deeper
// tactics rather than play random moves.
const anchors = [
  [400, 1, 12, 900, 360], [800, 2, 10, 640, 240], [1200, 3, 8, 480, 175], [1600, 5, 6, 230, 75],
  [2000, 7, 5, 170, 55], [2400, 12, 3, 45, 12], [2700, 14, 3, 15, 4],
] as const

function profile(level: number) {
  const upper = anchors.findIndex(([anchor]) => anchor >= level)
  if (upper <= 0) return anchors[upper < 0 ? anchors.length - 1 : 0]
  const low = anchors[upper - 1], high = anchors[upper]
  const t = (level - low[0]) / (high[0] - low[0])
  return low.map((value, index) => value + (high[index] - value) * t) as unknown as typeof anchors[number]
}

export function opponentDepth(level: number) {
  return Math.round(profile(level)[1])
}

export function opponentLines(level: number) {
  return Math.round(profile(level)[2])
}

function perspective(score: EvaluationScore, color: 'w' | 'b') {
  if (score.kind === 'cp') return color === 'w' ? score.centipawns : -score.centipawns
  return (score.winner === (color === 'w' ? 'white' : 'black') ? 1 : -1) * (10000 - score.moves)
}

function immediateLoss(move: Move, line: AnalysisLine) {
  const reply = line.steps[1]
  if (!reply) return 0
  const board = new Chess(move.after)
  const capture = board.move(reply.uci)
  if (!capture.captured) return 0
  const recovery = line.steps[2] ? board.move(line.steps[2].uci) : null
  return value[capture.captured] - (move.captured ? value[move.captured] : 0)
    - (recovery?.captured ? value[recovery.captured] : 0)
}

function naturalMove(move: Move, opening: boolean) {
  const backRank = move.color === 'w' ? '1' : '8'
  if (move.isKingsideCastle() || move.isQueensideCastle()) return 20
  if (move.captured) return 12
  if (opening && move.from[1] === backRank && (move.piece === 'n' || move.piece === 'b')) return 15
  if (opening && move.piece === 'p' && /^[de][45]$/.test(move.to)) return 12
  if (opening && move.piece === 'q') return -18
  return 0
}

/** Style preference in centipawn-like units: positive makes a candidate more attractive. Never overrides blunder limits. */
export type StyleBias = (move: Move, opening: boolean) => number

export function chooseTrainingMove(fen: string, analysis: AnalysisResult, level: number, random: number, style?: StyleBias, temperatureScale = 1) {
  if (analysis.fen !== fen || analysis.source !== 'stockfish' || !analysis.bestMove) return null
  const game = new Chess(fen)
  const legal = new Map(game.moves({ verbose: true }).map((move) => [move.lan, move]))
  const best = legal.get(analysis.bestMove)
  if (!best) return null
  const bestLine = analysis.lines.find((line) => line.steps[0]?.uci === best.lan)
  if (!bestLine || best.san.endsWith('#') || bestLine.score.kind === 'mate' || legal.size <= 1) return best.lan

  const weakness = Math.max(0, Math.min(1, (2450 - level) / 2050))
  const [, , , maxLoss, baseTemperature] = profile(level)
  const temperature = baseTemperature * temperatureScale
  const score = perspective(bestLine.score, best.color)
  const opening = Number(fen.split(' ')[5]) <= 12
  const tactical = game.isCheck() || Boolean(best.captured && best.piece !== 'p')
  const baselineLoss = immediateLoss(best, bestLine)
  const allowance = maxLoss * (tactical ? 0.62 : 1)
  // Below 1200 a loose minor piece or rook can be overlooked; the queen never is.
  const hangLimit = Math.max(225, baselineLoss + 180, 225 + Math.max(0, 1200 - level) * 0.4)

  const candidates = analysis.lines.flatMap((line) => {
    const move = legal.get(line.steps[0]?.uci)
    if (!move || (move !== best && line.score.kind === 'mate')) return []
    const loss = Math.max(0, score - perspective(line.score, best.color))
    if (move !== best && (loss > allowance || immediateLoss(move, line) > hangLimit)) return []
    const bias = weakness * naturalMove(move, opening) + (style ? style(move, opening) : 0)
    const weight = Math.exp(-(loss - bias) / temperature) * (move === best ? 1 + 0.5 * (1 - weakness) : 1)
    return [{ move, weight }]
  })
  let roll = Math.max(0, Math.min(0.999999, random)) * candidates.reduce((total, entry) => total + entry.weight, 0)
  for (const { move, weight } of candidates) {
    roll -= weight
    if (roll < 0) return move.lan
  }
  return best.lan
}
