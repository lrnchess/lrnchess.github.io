import { Chess } from 'chess.js'
import type { PieceSymbol, Square } from 'chess.js'
import type { Puzzle } from '../../core/adaptive.ts'
import type { Skill } from '../../core/events.ts'
import { pieceNames } from '../../core/explain.ts'
import { puzzleSkills } from '../../core/skills.ts'
import type { EndgamePosition } from '../../data/content.ts'

/**
 * One exercise model for every training family: a position, an objective, accepted solutions, a concept, a
 * difficulty and the evidence it produces. Pages are just collections of exercises.
 */
export interface Exercise {
  key: string
  family: string
  kind: 'line' | 'square' | 'choice'
  fen: string
  /** An opponent move played before the player starts (mistake reviews). */
  setup?: string
  /** Main solution in UCI, alternating player and opponent moves. */
  line: string[]
  /** First moves that are all fully correct (multiple solutions). */
  accept?: string[]
  square?: Square
  prompt: string
  difficulty?: number
  difficultyRd?: number
  themes: string[]
  concept?: string
  skills: Skill[]
  orientation: 'w' | 'b'
  source?: { label: string; url?: string }
  note?: string
}

const turnName = (fen: string) => fen.split(' ')[1] === 'w' ? 'White' : 'Black'

// The importer (scripts/import-lichess.mjs) has already played the opponent's move: the stored FEN is the position
// the player solves, and every stored move is part of the solution, starting with the player's.
export function fromPuzzle(puzzle: Puzzle, concept?: string): Exercise {
  // Lichess tags every mate of five or more moves "mateIn5", so the count comes from the solution itself.
  const mate = puzzle.themes.some((theme) => /^mateIn\d$/.test(theme)) ? Math.ceil(puzzle.moves.length / 2) : 0
  const side = turnName(puzzle.fen)
  return {
    key: 'puzzle:' + puzzle.id, family: 'puzzle', kind: 'line', fen: puzzle.fen, line: puzzle.moves,
    prompt: mate ? side + ' to move: mate in ' + mate + '.' : 'Find the best move for ' + side + '.',
    difficulty: puzzle.rating, difficultyRd: 75, themes: puzzle.themes, concept, skills: puzzleSkills(puzzle.themes),
    orientation: puzzle.fen.split(' ')[1] as 'w' | 'b', source: { label: 'Lichess puzzle ' + puzzle.id + ' (CC0)', url: puzzle.url },
  }
}

/** Endgame positions with Syzygy results: every move that keeps the best result is accepted. */
export function fromEndgame(position: EndgamePosition, concept: string): Exercise {
  const best = position.moves.filter((move) => move.category === position.moves[0].category)
  const turn = position.fen.split(' ')[1] as 'w' | 'b'
  const goal = position.category === 'win' ? 'win' : position.category === 'draw' ? 'hold the draw' : 'defend'
  return {
    key: 'endgame:' + position.title, family: 'endgame', kind: 'line', fen: position.fen, line: position.line.slice(0, 1), accept: best.map((move) => move.uci),
    prompt: turnName(position.fen) + ' to move. Find a move that keeps the ' + goal + '.', themes: ['endgame'], concept, skills: ['endgames'],
    orientation: turn, difficulty: 900, difficultyRd: 200, note: position.lesson, source: { label: 'Syzygy tablebase result via the Lichess tablebase' },
  }
}

// Generators: fresh positions every time, so mastery tests never reward a memorised answer. Each is verified by chess.js.
function seeded(seed: number) {
  return () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32)
}
const allSquares = Array.from({ length: 64 }, (_, i) => ('abcdefgh'[i % 8] + (Math.floor(i / 8) + 1)) as Square)

export function coordinateExercise(seed: number, orientation: 'w' | 'b'): Exercise {
  const square = allSquares[Math.floor(seeded(seed)() * 64)]
  return { key: 'coordinates:' + seed, family: 'coordinates', kind: 'square', fen: '8/8/8/8/8/8/8/8 w - - 0 1', line: [], square,
    prompt: 'Click ' + square + '.', themes: ['coordinates'], concept: 'coordinates', skills: ['visualization'], orientation }
}

function place(chess: Chess, random: () => number, piece: { type: PieceSymbol; color: 'w' | 'b' }, avoid: (square: Square) => boolean) {
  for (let tries = 0; tries < 100; tries++) {
    const square = allSquares[Math.floor(random() * 64)]
    if (chess.get(square) || avoid(square)) continue
    if (piece.type === 'p' && /[18]/.test(square[1])) continue
    chess.put(piece, square)
    return square
  }
  return null
}

function withKings(random: () => number) {
  const chess = new Chess()
  chess.clear()
  const wk = place(chess, random, { type: 'k', color: 'w' }, () => false)!
  place(chess, random, { type: 'k', color: 'b' }, (square) => Math.abs(square.charCodeAt(0) - wk.charCodeAt(0)) <= 1 && Math.abs(Number(square[1]) - Number(wk[1])) <= 1)
  return { chess }
}

/** "Capture the black pawn with your knight": one target is reachable, the decoys are not. */
export function pieceMoveExercise(seed: number): Exercise {
  const random = seeded(seed)
  const types: PieceSymbol[] = ['r', 'b', 'q', 'n', 'k', 'p']
  for (let attempt = 0; attempt < 300; attempt++) {
    const type = types[Math.floor(random() * types.length)]
    const { chess } = withKings(random)
    const from = type === 'k' ? chess.findPiece({ type: 'k', color: 'w' })[0] : place(chess, random, { type, color: 'w' }, () => false)
    if (!from) continue
    const moves = chess.moves({ square: from, verbose: true }).filter((move) => !move.promotion && !move.captured && /[2-7]/.test(move.to[1]))
    if (moves.length < 2) continue
    // Pawns capture diagonally: aim at a diagonal square for them.
    const targetSquare = type === 'p'
      ? ([String.fromCharCode(from.charCodeAt(0) - 1), String.fromCharCode(from.charCodeAt(0) + 1)].map((file) => file + (Number(from[1]) + 1)).filter((square) => /^[a-h][2-7]$/.test(square) && !chess.get(square as Square)) as Square[])[0]
      : moves[Math.floor(random() * moves.length)].to
    if (!targetSquare) continue
    chess.put({ type: 'p', color: 'b' }, targetSquare)
    let decoys = 0
    while (decoys < 2) {
      const square = place(chess, random, { type: 'p', color: 'b' }, () => false)
      if (!square) break
      const reachable = chess.moves({ square: from, verbose: true }).some((move) => move.to === square)
      if (reachable) chess.remove(square); else decoys += 1
    }
    const fen = chess.fen()
    const check = new Chess(fen)
    if (check.isCheck() || check.isGameOver()) continue
    const captures = check.moves({ verbose: true }).filter((move) => move.captured && move.from === from)
    if (captures.length !== 1 || captures[0].to !== targetSquare) continue
    // The opponent's king must not be in check either (a legal position).
    const flipped = fen.replace(' w ', ' b ')
    try { if (new Chess(flipped).isCheck()) continue } catch { continue }
    return { key: 'piece-moves:' + seed, family: 'piece-moves', kind: 'line', fen, line: [from + targetSquare], themes: ['piece-moves'], concept: 'piece-moves', skills: ['visualization'],
      prompt: 'Capture the reachable black pawn with your ' + pieceNames[type] + ' on ' + from + '.', orientation: 'w' }
  }
  throw new Error('No exercise generated')
}

const value: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }
/** Net material a capture wins, assuming a defended target means the capturer is lost. */
export function captureGain(chess: Chess, from: Square, to: Square) {
  const capturer = chess.get(from)!, target = chess.get(to)
  if (!target) return 0
  const defended = chess.attackers(to, target.color).length > 0
  return value[target.type] - (defended ? value[capturer.type] : 0)
}

/** Several captures are possible; only the best trade is accepted (all equally good ones count). */
export function bestCaptureExercise(seed: number): Exercise {
  const random = seeded(seed)
  for (let attempt = 0; attempt < 500; attempt++) {
    const { chess } = withKings(random)
    for (const type of ['q', 'r', 'n', 'b'] as PieceSymbol[]) if (random() < 0.6) place(chess, random, { type, color: 'w' }, () => false)
    for (const type of ['q', 'r', 'b', 'n', 'p', 'p'] as PieceSymbol[]) if (random() < 0.55) place(chess, random, { type, color: 'b' }, () => false)
    const fen = chess.fen()
    let game: Chess
    try { game = new Chess(fen); if (game.isCheck() || new Chess(fen.replace(' w ', ' b ')).isCheck()) continue } catch { continue }
    const captures = game.moves({ verbose: true }).filter((move) => move.captured && move.piece !== 'k')
    if (captures.length < 2) continue
    const scored = captures.map((move) => ({ move, gain: captureGain(game, move.from, move.to) }))
    const best = Math.max(...scored.map((item) => item.gain))
    const winners = scored.filter((item) => item.gain === best)
    if (best < 2 || winners.length === scored.length || scored.filter((item) => item.gain < best - 1).length < 1) continue
    return { key: 'best-capture:' + seed, family: 'best-capture', kind: 'line', fen, line: [winners[0].move.lan], accept: winners.map((item) => item.move.lan),
      themes: ['piece-values'], concept: 'piece-values', skills: ['tactics'], prompt: 'Several captures are possible. Make the one that wins the most material safely.', orientation: 'w' }
  }
  throw new Error('No exercise generated')
}
