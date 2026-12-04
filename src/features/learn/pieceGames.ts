/**
 * "Meet the pieces": one white piece against stationary black pawns (and, in each piece's second game, a guard piece).
 * A tiny move generator of its own: no kings, no turns, no checks, so chess.js would only get in the way.
 */
export type PieceId = 'r' | 'b' | 'q' | 'k' | 'n' | 'p'
export interface Level { w: string; t: string[]; g?: { type: 'r' | 'b' | 'n'; sq: string }; promote?: boolean }
export interface State { w: string; t: Set<string>; g: Level['g'] | null; type: PieceId; queen: boolean }

export const pieceName: Record<PieceId, string> = { r: 'rook', b: 'bishop', q: 'queen', k: 'king', n: 'knight', p: 'pawn' }
export const pieces: { id: PieceId; name: string; how: string; tip: string }[] = [
  { id: 'r', name: 'Rook', how: 'Moves in straight lines, up, down, left or right, as far as it likes. It cannot jump over pieces.', tip: 'Rooks love open lines with nothing in the way.' },
  { id: 'b', name: 'Bishop', how: 'Moves diagonally, as far as it likes. It stays on the same colour of square for the whole game.', tip: 'A bishop on a light square can never reach a dark one.' },
  { id: 'q', name: 'Queen', how: 'Moves like a rook and a bishop together: straight or diagonal, as far as she likes.', tip: 'She is the strongest piece, so keep her safe.' },
  { id: 'k', name: 'King', how: 'Steps one square in any direction, and may never step onto a square an enemy piece attacks.', tip: 'Lose the king and you lose the game. Keep him safe first.' },
  { id: 'n', name: 'Knight', how: 'Jumps in an L: two squares one way, then one to the side. It is the only piece that jumps over others.', tip: 'A knight always lands on the other colour.' },
  { id: 'p', name: 'Pawn', how: 'Moves one square forward (two on its first move) but captures one square diagonally forward. On the far side it becomes a queen.', tip: 'Pawns never move backwards, so every pawn move is a promise.' },
]
export const levels: Record<PieceId, [Level, Level]> = {
  r: [{ w: 'a1', t: ['a5', 'e5', 'e8'] }, { w: 'h1', t: ['h6', 'c6', 'c2'], g: { type: 'b', sq: 'd3' } }],
  b: [{ w: 'c1', t: ['f4', 'h6', 'd8'] }, { w: 'f1', t: ['b5', 'e8', 'h5'], g: { type: 'r', sq: 'a3' } }],
  q: [{ w: 'd1', t: ['d7', 'a4', 'h5', 'g8'] }, { w: 'd1', t: ['b7', 'g7', 'b3', 'h3'], g: { type: 'n', sq: 'e5' } }],
  k: [{ w: 'e1', t: ['e3', 'g2', 'c3'] }, { w: 'e1', t: ['e4', 'b2', 'g3'], g: { type: 'r', sq: 'h5' } }],
  n: [{ w: 'b1', t: ['c3', 'e4', 'f6'] }, { w: 'g1', t: ['e2', 'c3', 'd5', 'f6'], g: { type: 'b', sq: 'c8' } }],
  p: [{ w: 'b2', t: ['c5', 'd6'], promote: true }, { w: 'a2', t: ['b3', 'c4', 'd5'], promote: true }],
}
export const introSquare: Record<PieceId, string> = { r: 'd4', b: 'd4', q: 'd4', k: 'd4', n: 'd4', p: 'e2' }

const F = 'abcdefgh'
export const sq = (f: number, r: number) => F[f] + (r + 1)
export const fr = (s: string): [number, number] => [F.indexOf(s[0]), Number(s[1]) - 1]
const ok = (f: number, r: number) => f >= 0 && f < 8 && r >= 0 && r < 8
const straight = [[1, 0], [-1, 0], [0, 1], [0, -1]], diagonal = [[1, 1], [1, -1], [-1, 1], [-1, -1]]
const slides: Partial<Record<string, number[][]>> = { r: straight, b: diagonal, q: [...straight, ...diagonal] }
const jumps: Partial<Record<string, number[][]>> = { n: [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]], k: [...straight, ...diagonal] }

/** Squares reached from `from` with `occ` occupied. Pawns split into quiet moves and diagonal hits; black pawns point down. */
export function reach(type: string, from: string, occ: Set<string>, color: 'w' | 'b' = 'w') {
  const [f, r] = fr(from), out: string[] = []
  if (type === 'p') {
    const d = color === 'w' ? 1 : -1, quiet: string[] = []
    if (ok(f, r + d) && !occ.has(sq(f, r + d))) {
      quiet.push(sq(f, r + d))
      if (r === (color === 'w' ? 1 : 6) && !occ.has(sq(f, r + 2 * d))) quiet.push(sq(f, r + 2 * d))
    }
    return { quiet, hits: [-1, 1].filter((x) => ok(f + x, r + d)).map((x) => sq(f + x, r + d)) }
  }
  for (const [x, y] of jumps[type] ?? []) if (ok(f + x, r + y)) out.push(sq(f + x, r + y))
  for (const [x, y] of slides[type] ?? []) for (let i = 1; ok(f + x * i, r + y * i); i++) { const s = sq(f + x * i, r + y * i); out.push(s); if (occ.has(s)) break }
  return { quiet: out, hits: out }
}

export const fresh = (level: Level, type: PieceId): State => ({ w: level.w, t: new Set(level.t), g: level.g ? { ...level.g } : null, type, queen: false })
export const occupied = (s: State) => { const o = new Set(s.t); if (s.g) o.add(s.g.sq); return o }

/** In each piece's second game, the guard and the black pawns (diagonally downwards) protect squares. */
export function guarded(s: State, game: number) {
  const d = new Set<string>()
  if (game === 0) return d
  const occ = occupied(s); occ.add(s.w)
  if (s.g) reach(s.g.type, s.g.sq, occ, 'b').hits.forEach((x) => d.add(x))
  for (const t of s.t) { const [f, r] = fr(t); for (const x of [-1, 1]) if (ok(f + x, r - 1)) d.add(sq(f + x, r - 1)) }
  return d
}
/** Who guards a square: the guard piece's name, or 'pawn'. */
export function guardedBy(s: State, square: string) {
  return s.g && reach(s.g.type, s.g.sq, new Set([...occupied(s), s.w]), 'b').hits.includes(square) ? pieceName[s.g.type] : 'pawn'
}
export function moves(s: State) {
  const type = s.queen ? 'q' : s.type, occ = occupied(s), { quiet, hits } = reach(type, s.w, occ)
  return type === 'p' ? [...quiet, ...hits.filter((h) => occ.has(h))] : quiet
}
export function play(s: State, to: string): State {
  const next = { ...s, t: new Set(s.t), g: s.g && s.g.sq !== to ? { ...s.g } : null, w: to }
  next.t.delete(to)
  if (next.type === 'p' && to[1] === '8') next.queen = true
  return next
}
export const won = (s: State, level: Level) => !s.t.size && (!level.promote || s.queen)

/** Fewest moves: breadth-first search over (square, pawns left, guard, promoted), never stepping onto a guarded square. */
export function fewest(level: Level, game: number, type: PieceId) {
  const key = (s: State) => s.w + [...s.t].sort().join('') + (s.g ? s.g.sq : '-') + s.queen
  let frontier = [fresh(level, type)]
  const seen = new Set([key(frontier[0])])
  for (let depth = 0; depth < 30 && frontier.length; depth++) {
    const next: State[] = []
    for (const s of frontier) {
      if (won(s, level)) return depth
      const bad = guarded(s, game)
      for (const m of moves(s)) { if (bad.has(m)) continue; const n = play(s, m), k = key(n); if (!seen.has(k)) { seen.add(k); next.push(n) } }
    }
    frontier = next
  }
  return null
}
/** Three stars for the fewest moves possible, two for up to two more, one for clearing it at all. */
export const stars = (count: number, best: number) => count <= best ? 3 : count <= best + 2 ? 2 : 1
