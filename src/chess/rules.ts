import { Chess } from 'chess.js'
import type { Move, Square } from 'chess.js'

export type Promotion = 'q' | 'r' | 'b' | 'n'
export const promotions: { piece: Promotion; label: string }[] = [
  { piece: 'q', label: 'Queen' },
  { piece: 'r', label: 'Rook' },
  { piece: 'b', label: 'Bishop' },
  { piece: 'n', label: 'Knight' },
]

export function movesFrom(game: Chess, from: Square) {
  if (game.isGameOver()) return []
  return game.moves({ square: from, verbose: true })
}

export function moveOptions(game: Chess, from: Square, to: Square) {
  return movesFrom(game, from).filter((move) => move.to === to)
}

export function playMove(game: Chess, from: Square, to: Square, promotion?: Promotion) {
  const candidate = moveOptions(game, from, to).find((move) => move.promotion === promotion)
  return candidate ? game.move({ from, to, promotion }) : null
}

export function loadPosition(fen: string): Chess {
  const fields = fen.trim().split(/\s+/)
  if (fields.length !== 6) throw new Error('Enter a FEN with all six fields.')
  const game = new Chess(fields.join(' '))
  for (const color of ['w', 'b'] as const) {
    const army = game.board().flat().filter((piece) => piece?.color === color)
    if (army.length > 16 || army.filter((piece) => piece?.type === 'p').length > 8) {
      throw new Error('A side cannot have more than 16 pieces or eight pawns.')
    }
  }
  const turn = game.turn()
  const other = turn === 'w' ? 'b' : 'w'
  const otherKing = game.findPiece({ type: 'k', color: other })[0]
  if (game.isAttacked(otherKing, turn)) {
    throw new Error('The side that just moved cannot be in check.')
  }

  for (const right of [
    { flag: 'K', from: 'e1', rook: 'h1', color: 'w' },
    { flag: 'Q', from: 'e1', rook: 'a1', color: 'w' },
    { flag: 'k', from: 'e8', rook: 'h8', color: 'b' },
    { flag: 'q', from: 'e8', rook: 'a8', color: 'b' },
  ] as const) {
    if (!fields[2].includes(right.flag)) continue
    const king = game.get(right.from)
    const rook = game.get(right.rook)
    if (king?.type !== 'k' || king.color !== right.color || rook?.type !== 'r' || rook.color !== right.color) {
      throw new Error('Castling rights require a king and rook on their starting squares.')
    }
  }

  const target = fields[3]
  if (target !== '-') {
    const file = target[0]
    const pawn = game.get((file + (turn === 'w' ? '5' : '4')) as Square)
    const origin = game.get((file + (turn === 'w' ? '7' : '2')) as Square)
    if (game.get(target as Square) || origin || pawn?.type !== 'p' || pawn.color !== other) {
      throw new Error('The en passant square must follow a two-square pawn move.')
    }
  }

  return game
}

export function historyRows(history: Move[]) {
  const rows: { number: number; w?: string; b?: string }[] = []
  if (!history.length) return rows

  let moveNumber = Number(history[0].before.split(' ')[5])
  for (const move of history) {
    const previous = rows.at(-1)
    const row = previous?.number === moveNumber ? previous : { number: moveNumber }
    if (row !== previous) rows.push(row)
    row[move.color] = move.san
    if (move.color === 'b') moveNumber += 1
  }
  return rows
}

/** Dropping or tapping the king onto its own rook means castling on that side, as on most chess sites. */
export function castleOntoRook(moves: Move[], from: Square, to: Square) {
  return moves.find((move) => move.from === from && move.piece === 'k' && to[1] === from[1]
    && (move.flags.includes('k') && to[0] === 'h' || move.flags.includes('q') && to[0] === 'a'))
}

/** a1 is dark, h1 is light: "light on the right" for both players. */
export const isLightSquare = (square: string) => (square.charCodeAt(0) - 97 + Number(square[1])) % 2 === 0

/**
 * Whether a piece could ever go from one square to another by its own way of moving, ignoring the pieces in between.
 * Premoves are queued on this alone; whether the move is legal is only known once the opponent has replied.
 */
export function premoveReach(type: string, color: 'w' | 'b', from: Square, to: Square) {
  const dx = to.charCodeAt(0) - from.charCodeAt(0), dy = Number(to[1]) - Number(from[1])
  const ax = Math.abs(dx), ay = Math.abs(dy)
  if (!ax && !ay) return false
  const home = color === 'w' ? '1' : '8', forward = color === 'w' ? 1 : -1
  switch (type) {
    case 'n': return ax * ay === 2
    case 'b': return ax === ay
    case 'r': return !ax || !ay
    case 'q': return ax === ay || !ax || !ay
    case 'k': return Math.max(ax, ay) === 1 || (from === 'e' + home && to[1] === home && 'acgh'.includes(to[0]))
    case 'p': return (dy === forward && ax <= 1) || (!ax && dy === 2 * forward && from[1] === (color === 'w' ? '2' : '7'))
    default: return false
  }
}
