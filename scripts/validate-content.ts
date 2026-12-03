// Checks every shipped lesson and dataset: concept graph, puzzle legality, endgame lines and opening PGNs.
// Run with: npm run validate
import { readFileSync } from 'node:fs'
import { Chess } from 'chess.js'
import { concepts, validateConceptGraph } from '../src/content/concepts.ts'

const problems: string[] = validateConceptGraph()
const json = (name: string) => JSON.parse(readFileSync(new URL('../public/data/' + name + '.json', import.meta.url), 'utf8'))
const play = (fen: string, moves: string[]) => { const chess = new Chess(fen); for (const uci of moves) chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }); return chess }

const puzzles = json('puzzles') as { id: string; fen: string; moves: string[]; themes: string[] }[]
const themes = new Set(puzzles.flatMap((puzzle) => puzzle.themes))
for (const puzzle of puzzles) {
  try { play(puzzle.fen, puzzle.moves) } catch { problems.push('Puzzle ' + puzzle.id + ' has an illegal move') }
}
for (const concept of concepts) {
  if ('themes' in concept.practice) for (const theme of concept.practice.themes) {
    if (!themes.has(theme)) problems.push(concept.id + ' practises theme "' + theme + '", which no puzzle has')
  }
}
const endgames = json('endgames') as { title: string; fen: string; line: string[] }[]
for (const endgame of endgames) {
  try { play(endgame.fen, endgame.line) } catch { problems.push('Endgame "' + endgame.title + '" has an illegal line') }
}
const openings = json('openings') as { id: number; name: string; pgn: string }[]
for (const opening of openings) {
  try { new Chess().loadPgn(opening.pgn) } catch { problems.push('Opening ' + opening.id + ' (' + opening.name + ') has an invalid PGN') }
}

console.log('Checked ' + concepts.length + ' concepts, ' + puzzles.length + ' puzzles, ' + endgames.length + ' endgames, ' + openings.length + ' openings.')
if (problems.length) { console.error(problems.slice(0, 50).join('\n') + (problems.length > 50 ? '\n…and ' + (problems.length - 50) + ' more' : '')); process.exit(1) }
console.log('All content valid.')
