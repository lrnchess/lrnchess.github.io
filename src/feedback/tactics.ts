import { Chess } from 'chess.js'
import type { Color, PieceSymbol, Square } from 'chess.js'
import type { AnalysisResult, EvaluationScore, VariationStep } from '../engine/types.ts'

// Experimental until measured against a hand-labeled position set; see scripts/tactic-labels.mjs.
export type MotifKind = 'loose-piece' | 'knight-fork' | 'forced-mate' | 'back-rank-mate'
export interface Motif {
  kind: MotifKind
  attacker: Color
  /** Square of the captured or forking piece's first target. */
  target?: Square
  piece?: PieceSymbol
  forkTargets?: Square[]
  /** Material won for the attacker along the verified line, in centipawns. */
  gain?: number
  mateIn?: number
  /** For loose pieces: whether the target had a defender (then it was worth more than its capturer). */
  defended?: boolean
  line: VariationStep[]
}

const value: Record<PieceSymbol, number> = { p: 100, n: 300, b: 300, r: 500, q: 900, k: 0 }
const other = (color: Color): Color => color === 'w' ? 'b' : 'w'
const MIN_GAIN = 200

export function scoreFor(score: EvaluationScore, color: Color) {
  if (score.kind === 'cp') return color === 'w' ? score.centipawns : -score.centipawns
  return ((score.winner === 'white') === (color === 'w') ? 1 : -1) * (10_000 - score.moves)
}

function balance(chess: Chess, color: Color) {
  return chess.board().flat().reduce((sum, square) => sum + (square ? (square.color === color ? 1 : -1) * value[square.type] : 0), 0)
}

/** Material the attacker gains by the end of the engine's line (at most six plies, enough to finish exchanges). */
function materialGain(fen: string, steps: VariationStep[], color: Color) {
  const chess = new Chess(fen)
  const start = balance(chess, color)
  for (const step of steps.slice(0, 6)) chess.move(step.uci)
  return balance(chess, color) - start
}

function bestLine(analysis: AnalysisResult, fen: string) {
  return analysis.fen === fen && analysis.source === 'stockfish' ? analysis.lines[0] : undefined
}

function isBackRankMate(chess: Chess) {
  const mated = chess.turn()
  const king = chess.board().flat().find((square) => square?.type === 'k' && square.color === mated)?.square
  const home = mated === 'w' ? '1' : '8'
  const last = chess.history({ verbose: true }).at(-1)
  if (!king || king[1] !== home || !last || !['r', 'q'].includes(last.piece) || last.to[1] !== home) return false
  const forward = String(Number(home) + (mated === 'w' ? 1 : -1))
  const file = king.charCodeAt(0)
  const blockers = [file - 1, file, file + 1].filter((code) => code >= 97 && code <= 104)
    .filter((code) => chess.get((String.fromCharCode(code) + forward) as Square)?.color === mated)
  return blockers.length >= 2
}

/** A mate the engine found whose line is replayed to an actual checkmate. */
export function forcedMate(fen: string, analysis: AnalysisResult, color: Color): Motif | null {
  const line = bestLine(analysis, fen)
  if (!line || line.score.kind !== 'mate' || (line.score.winner === 'white') !== (color === 'w') || line.score.moves > 5) return null
  if (new Chess(fen).turn() !== color) return null
  const chess = new Chess(fen)
  try { for (const step of line.steps) chess.move(step.uci) } catch { return null }
  if (!chess.isCheckmate()) return null
  return { kind: isBackRankMate(chess) ? 'back-rank-mate' : 'forced-mate', attacker: color, mateIn: line.score.moves, line: line.steps }
}

/** The best move captures a piece that is undefended or worth more than the capturer, and the line keeps at least two pawns. */
export function loosePieceCapture(fen: string, analysis: AnalysisResult, color: Color): Motif | null {
  const line = bestLine(analysis, fen)
  const first = line?.steps[0]
  if (!line || !first || new Chess(fen).turn() !== color) return null
  const position = new Chess(fen)
  const move = position.move(first.uci)
  if (!move.captured || move.captured === 'p') return null
  const defended = new Chess(fen).attackers(move.to, other(color)).length > 0
  if (defended && value[move.captured] <= value[move.piece]) return null
  const gain = materialGain(fen, line.steps, color)
  if (gain < MIN_GAIN || scoreFor(line.score, color) < 150) return null
  return { kind: 'loose-piece', attacker: color, target: move.to, piece: move.captured, gain, defended, line: line.steps.slice(0, 6) }
}

const knightJumps = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]]

/** The best move puts a knight on a square attacking two or more of the king, queen, rooks or undefended pieces, and wins material. */
export function knightFork(fen: string, analysis: AnalysisResult, color: Color): Motif | null {
  const line = bestLine(analysis, fen)
  const first = line?.steps[0]
  if (!line || !first || new Chess(fen).turn() !== color) return null
  const chess = new Chess(fen)
  const move = chess.move(first.uci)
  if (move.piece !== 'n') return null
  const targets = knightJumps.flatMap(([df, dr]) => {
    const file = move.to.charCodeAt(0) + df, rank = Number(move.to[1]) + dr
    if (file < 97 || file > 104 || rank < 1 || rank > 8) return []
    const square = (String.fromCharCode(file) + rank) as Square
    const piece = chess.get(square)
    if (!piece || piece.color === color) return []
    const valuable = ['k', 'q', 'r'].includes(piece.type) || (piece.type !== 'p' && chess.attackers(square, other(color)).length === 0)
    return valuable ? [square] : []
  })
  if (targets.length < 2) return null
  const gain = materialGain(fen, line.steps, color)
  if (gain < MIN_GAIN || scoreFor(line.score, color) < 150) return null
  return { kind: 'knight-fork', attacker: color, target: targets[0], forkTargets: targets, gain, line: line.steps.slice(0, 6) }
}

/** Returns a verified tactic for `color` in this position, or null when no simple cause can be established. */
export function detectTactic(fen: string, analysis: AnalysisResult, color: Color) {
  return forcedMate(fen, analysis, color) ?? knightFork(fen, analysis, color) ?? loosePieceCapture(fen, analysis, color)
}

/** True when the played move is the motif move or another engine line within 50 cp of the best (alternatives are accepted). */
export function foundAlternative(analysis: AnalysisResult, played: string, color: Color) {
  const best = analysis.lines[0]
  const line = analysis.lines.find((candidate) => candidate.steps[0]?.uci === played)
  return Boolean(best && line && scoreFor(line.score, color) >= scoreFor(best.score, color) - 50)
}
