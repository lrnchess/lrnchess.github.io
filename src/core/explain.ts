import { Chess } from 'chess.js'
import type { Color, PieceSymbol, Square } from 'chess.js'

/**
 * Explanations built only from facts chess.js can verify: which piece moved, what it attacks, whether it checks or
 * mates, and how material changes along a known line. No guessed intentions.
 */
export const pieceNames: Record<PieceSymbol, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }
const values: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }
const colorName = (color: Color) => color === 'w' ? 'White' : 'Black'

export function material(chess: Chess, color: Color) {
  return chess.board().flat().reduce((sum, piece) => sum + (piece ? (piece.color === color ? 1 : -1) * values[piece.type] : 0), 0)
}

/** Enemy pieces the moved piece attacks right after the move (kings, and pieces worth more or undefended). */
export function targetsAfter(fen: string, uci: string) {
  const chess = new Chess(fen)
  const move = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
  const targets: { square: Square; type: PieceSymbol; defended: boolean }[] = []
  for (const row of chess.board()) for (const piece of row) {
    if (!piece || piece.color === move.color) continue
    const attackers = chess.attackers(piece.square, move.color)
    if (!attackers.includes(move.to)) continue
    const defended = chess.attackers(piece.square, piece.color).length > 0
    if (piece.type === 'k' || values[piece.type] > values[move.piece] || !defended) targets.push({ square: piece.square, type: piece.type, defended })
  }
  return { move, targets, check: chess.inCheck(), mate: chess.isCheckmate() }
}

/** Material change for the mover along a line of UCI moves (starting with the mover's move). */
export function lineGain(fen: string, line: string[]) {
  const chess = new Chess(fen)
  const color = chess.turn()
  const start = material(chess, color)
  for (const uci of line) {
    try { chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }) } catch { break }
  }
  return { gain: material(chess, color) - start, mate: chess.isCheckmate(), final: chess }
}

/** One or two verified sentences about the key move of a solution. */
export function explainSolution(fen: string, line: string[]) {
  const first = line[0]
  if (!first) return ''
  const { move, targets, check, mate } = targetsAfter(fen, first)
  const parts: string[] = []
  const what = move.san + ' moves the ' + pieceNames[move.piece] + (move.captured ? ' and captures a ' + pieceNames[move.captured] : '') + '.'
  parts.push(what)
  if (mate) return move.san + ' is checkmate: the king has no legal escape.'
  const named = targets.map((target) => pieceNames[target.type] + ' on ' + target.square)
  if (targets.length >= 2) parts.push('It attacks ' + named.slice(0, -1).join(', ') + ' and ' + named.at(-1) + ' at once.')
  else if (check) parts.push('It gives check, so the reply is forced.')
  else if (targets.length === 1) parts.push('It attacks the ' + named[0] + (targets[0].defended ? '.' : ', which is undefended.'))
  const { gain, mate: endsInMate } = lineGain(fen, line)
  if (endsInMate) parts.push('The line ends in checkmate.')
  else if (gain >= 2) parts.push('By the end of the line ' + colorName(move.color) + ' is ' + gain + ' points of material ahead of where it started.')
  return parts.join(' ')
}

/** What the opponent could do if it were their move: checks and captures of undefended or more valuable pieces. */
export function threats(fen: string) {
  const parts = fen.split(' ')
  parts[1] = parts[1] === 'w' ? 'b' : 'w'
  parts[3] = '-'
  let chess: Chess
  try { chess = new Chess(parts.join(' ')) } catch { return [] }
  return chess.moves({ verbose: true }).filter((move) => {
    if (move.san.includes('#')) return true
    if (!move.captured) return false
    const defended = new Chess(fen).attackers(move.to, move.color === 'w' ? 'b' : 'w').length > 0
    return !defended || values[move.captured] > values[move.piece]
  }).map((move) => ({ san: move.san, from: move.from, to: move.to, mate: move.san.includes('#'), captured: move.captured }))
    .sort((a, b) => Number(b.mate) - Number(a.mate) || values[b.captured ?? 'p'] - values[a.captured ?? 'p']).slice(0, 3)
}

/** The board area of a square, for the second hint level. */
export function area(square: string) {
  const file = square.charCodeAt(0) - 97, rank = Number(square[1])
  const side = file <= 2 ? 'queenside' : file >= 5 ? 'kingside' : 'centre'
  const depth = rank <= 2 ? 'White’s back ranks' : rank >= 7 ? 'Black’s back ranks' : ''
  return depth && side !== 'centre' ? 'on the ' + side + ', near ' + depth : side === 'centre' ? 'in the centre' : 'on the ' + side
}

/** Book-style figurine notation: Nxe5 becomes ♘xe5. Only touches tokens shaped like a move. */
export const figurine = (text: string) => text.replace(/\b([KQRBN])(?=[a-h]?[1-8]?x?[a-h][1-8])/g, (piece) => ({ K: '♔', Q: '♕', R: '♖', B: '♗', N: '♘' })[piece]!)
