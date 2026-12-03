import { Chess } from 'chess.js'
import type { Color, Square } from 'chess.js'

export type EndKind = 'win' | 'lose' | 'stalemate'

/** What the end-of-game effect shows: who is mated or stalemated, why, and the result as a scoresheet would write it. */
export interface EndScene {
  kind: EndKind
  /** The mated or stalemated king. */
  king: Square
  otherKing: Square
  /** Square of the move that ended the game. */
  last: Square | null
  /** Pieces giving check (empty for stalemate). */
  attackers: Square[]
  /** Squares around the king it cannot use because they are attacked (or hold an enemy piece). */
  covered: Square[]
  /** Squares around the king taken by its own pieces. */
  blocked: Square[]
  score: '1–0' | '0–1' | '½–½'
  move: string
  /** Named only when the position shows it for certain. */
  pattern?: 'Back-rank mate' | 'Smothered mate'
}

export function neighbours(square: Square) {
  const file = square.charCodeAt(0) - 97, rank = Number(square[1]), list: Square[] = []
  for (let df = -1; df <= 1; df++) for (let dr = -1; dr <= 1; dr++) {
    const f = file + df, r = rank + dr
    if ((df || dr) && f >= 0 && f < 8 && r >= 1 && r <= 8) list.push((String.fromCharCode(97 + f) + r) as Square)
  }
  return list
}

/** The scene for a finished game, or null when the position is not checkmate or stalemate. */
export function endScene(fen: string, player: Color, last?: { to: Square; san: string }): EndScene | null {
  const chess = new Chess(fen)
  const mate = chess.isCheckmate()
  if (!mate && !chess.isStalemate()) return null
  const side = chess.turn(), enemy: Color = side === 'w' ? 'b' : 'w'
  const king = chess.findPiece({ type: 'k', color: side })[0], otherKing = chess.findPiece({ type: 'k', color: enemy })[0]
  const attackers = mate ? chess.attackers(king, enemy) : []
  const covered: Square[] = [], blocked: Square[] = []
  for (const square of neighbours(king)) (chess.get(square)?.color === side ? blocked : covered).push(square)
  let pattern: EndScene['pattern']
  if (mate) {
    const home = side === 'w' ? '1' : '8', front = String(Number(home) + (side === 'w' ? 1 : -1))
    const kinds = attackers.map((square) => chess.get(square)?.type)
    if (attackers.length === 1 && kinds[0] === 'n' && !covered.length) pattern = 'Smothered mate'
    else if (king[1] === home && attackers.every((square, i) => square[1] === home && (kinds[i] === 'r' || kinds[i] === 'q'))
      && neighbours(king).filter((square) => square[1] === front).every((square) => blocked.includes(square))) pattern = 'Back-rank mate'
  }
  return {
    kind: mate ? (side === player ? 'lose' : 'win') : 'stalemate', king, otherKing, last: last?.to ?? null, attackers, covered, blocked,
    score: mate ? (side === 'b' ? '1–0' : '0–1') : '½–½', move: last?.san ?? '', pattern,
  }
}
