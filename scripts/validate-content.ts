// Checks every shipped lesson and dataset: concept graph, puzzle legality, endgame lines and opening PGNs.
// Run with: npm run validate
import { readFileSync } from 'node:fs'
import { Chess } from 'chess.js'
import { concepts, validateConceptGraph } from '../src/content/concepts.ts'

const problems: string[] = validateConceptGraph()
const json = (name: string) => JSON.parse(readFileSync(new URL('../public/data/' + name + '.json', import.meta.url), 'utf8'))
const play = (fen: string, moves: string[]) => { const chess = new Chess(fen); for (const uci of moves) chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }); return chess }

// A start position must be one a player can actually face: legal (the side that just moved is not in check),
// not already finished, and with castling rights that match the board (chess.js does not check this itself and
// would let a lone king "castle").
function startProblem(fen: string) {
  let chess: Chess
  try { chess = new Chess(fen) } catch { return 'invalid FEN' }
  const other = chess.turn() === 'w' ? 'b' : 'w'
  if (chess.isAttacked(chess.findPiece({ type: 'k', color: other })[0], chess.turn())) return 'the side not to move is in check'
  if (chess.isGameOver()) return 'the game is already over'
  const rights = fen.split(' ')[2]
  const home = { K: ['e1', 'h1', 'w'], Q: ['e1', 'a1', 'w'], k: ['e8', 'h8', 'b'], q: ['e8', 'a8', 'b'] } as const
  for (const flag of rights === '-' ? [] : rights.split('') as (keyof typeof home)[]) {
    const [king, rook, color] = home[flag]
    if (chess.get(king)?.type !== 'k' || chess.get(king)?.color !== color || chess.get(rook)?.type !== 'r' || chess.get(rook)?.color !== color) return 'castling right ' + flag + ' without king and rook at home'
  }
  return null
}

const puzzles = json('puzzles') as { id: string; fen: string; moves: string[]; themes: string[] }[]
const themes = new Set(puzzles.flatMap((puzzle) => puzzle.themes))
for (const puzzle of puzzles) {
  const start = startProblem(puzzle.fen)
  if (start) { problems.push('Puzzle ' + puzzle.id + ': ' + start); continue }
  // Stored moves are the solution, starting with the side to move (the importer already played the opponent's move).
  let end: Chess
  try { end = play(puzzle.fen, puzzle.moves) } catch { problems.push('Puzzle ' + puzzle.id + ' has an illegal move'); continue }
  const mate = puzzle.themes.find((theme) => /^mateIn\d$/.test(theme))
  if (mate) {
    const playerMoves = Math.ceil(puzzle.moves.length / 2)
    if (!end.isCheckmate() || end.turn() === puzzle.fen.split(' ')[1]) problems.push('Puzzle ' + puzzle.id + ' is tagged ' + mate + ' but its line does not mate for the solver')
    // Lichess tags any mate of five or more moves as mateIn5; the prompt counts the real length instead.
    else if (mate === 'mateIn5' ? playerMoves < 5 : playerMoves !== Number(mate.slice(6))) problems.push('Puzzle ' + puzzle.id + ' is tagged ' + mate + ' but mates in ' + playerMoves)
  }
}
for (const concept of concepts) {
  if ('themes' in concept.practice) for (const theme of concept.practice.themes) {
    if (!themes.has(theme)) problems.push(concept.id + ' practises theme "' + theme + '", which no puzzle has')
  }
}
const endgames = json('endgames') as { title: string; fen: string; line: string[]; moves: { uci: string }[] }[]
for (const endgame of endgames) {
  const start = startProblem(endgame.fen)
  if (start) { problems.push('Endgame "' + endgame.title + '": ' + start); continue }
  try { play(endgame.fen, endgame.line) } catch { problems.push('Endgame "' + endgame.title + '" has an illegal line') }
  const legal = new Set(new Chess(endgame.fen).moves({ verbose: true }).map((move) => move.lan))
  if (endgame.moves.some((move) => !legal.has(move.uci))) problems.push('Endgame "' + endgame.title + '" lists an illegal accepted move')
}
const book = json('book') as Record<string, string[]>
for (const [key, replies] of Object.entries(book)) {
  const fen = key + ' 0 1'
  const start = startProblem(fen)
  if (start) { problems.push('Book position ' + key + ': ' + start); continue }
  const legal = new Set(new Chess(fen).moves({ verbose: true }).map((move) => move.lan))
  if (replies.some((uci) => !legal.has(uci))) problems.push('Book position ' + key + ' lists an illegal move')
}
const openings = json('openings') as { id: number; name: string; pgn: string }[]
for (const opening of openings) {
  try { new Chess().loadPgn(opening.pgn) } catch { problems.push('Opening ' + opening.id + ' (' + opening.name + ') has an invalid PGN') }
}

console.log('Checked ' + concepts.length + ' concepts, ' + puzzles.length + ' puzzles, ' + endgames.length + ' endgames, ' + Object.keys(book).length + ' book positions, ' + openings.length + ' openings.')
if (problems.length) { console.error(problems.slice(0, Number(process.env.SHOW ?? 50)).join('\n') + (problems.length > 50 ? '\n…and ' + (problems.length - 50) + ' more' : '')); process.exit(1) }
console.log('All content valid.')
