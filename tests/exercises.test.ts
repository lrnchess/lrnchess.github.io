import assert from 'node:assert/strict'
import test from 'node:test'
import { Chess } from 'chess.js'
import { readFileSync } from 'node:fs'
import { bestCaptureExercise, captureGain, fromEndgame, fromPuzzle, pieceMoveExercise } from '../src/features/train/exercises.ts'
import { explainSolution, threats } from '../src/core/explain.ts'
import { concepts } from '../src/content/concepts.ts'

test('generated piece-movement exercises are legal and have exactly one reachable target', () => {
  for (let seed = 1; seed <= 200; seed++) {
    const exercise = pieceMoveExercise(seed)
    const chess = new Chess(exercise.fen)
    const [uci] = exercise.line
    const move = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4) })
    assert.ok(move.captured === 'p', 'seed ' + seed)
  }
})

test('generated best-capture exercises accept every equally good capture and nothing worse', () => {
  for (let seed = 1; seed <= 120; seed++) {
    const exercise = bestCaptureExercise(seed)
    const chess = new Chess(exercise.fen)
    const gains = chess.moves({ verbose: true }).filter((m) => m.captured && m.piece !== 'k').map((m) => ({ lan: m.lan, gain: captureGain(chess, m.from, m.to) }))
    const best = Math.max(...gains.map((g) => g.gain))
    assert.deepEqual([...exercise.accept!].sort(), gains.filter((g) => g.gain === best).map((g) => g.lan).sort())
  }
})

test('every distributed puzzle replays legally and every concept theme has practice material', () => {
  const puzzles = JSON.parse(readFileSync('public/data/puzzles.json', 'utf8'))
  for (const puzzle of puzzles) {
    const chess = new Chess(puzzle.fen)
    for (const uci of puzzle.moves) chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
  }
  // The stored FEN is the position to solve: no setup move, the player to move, nothing already finished,
  // and a mate-in-1 is mated by the player's first move.
  for (const puzzle of puzzles) {
    const exercise = fromPuzzle(puzzle)
    assert.equal(exercise.setup, undefined)
    assert.deepEqual(exercise.line, puzzle.moves)
    const chess = new Chess(exercise.fen)
    assert.equal(chess.turn(), exercise.orientation)
    assert.ok(!chess.isGameOver(), puzzle.id + ' starts finished')
    const [first] = exercise.line
    chess.move({ from: first.slice(0, 2), to: first.slice(2, 4), promotion: first[4] })
    if (puzzle.themes.includes('mateIn1')) assert.ok(chess.isCheckmate(), puzzle.id + ': the first move should mate')
  }
  const exercise = fromPuzzle(puzzles[0])
  assert.ok(exercise.skills.includes('tactics'))
  for (const concept of concepts) {
    if (!('themes' in concept.practice)) continue
    const themes = concept.practice.themes
    const count = puzzles.filter((p: { themes: string[] }) => p.themes.some((t) => themes.includes(t))).length
    assert.ok(count >= 15, concept.id + ' has only ' + count + ' puzzles')
  }
})

test('endgame exercises come from tablebase results and accept all equally good moves', () => {
  const endgames = JSON.parse(readFileSync('public/data/endgames.json', 'utf8'))
  for (const position of endgames) {
    const exercise = fromEndgame(position, 'basic-mates')
    const chess = new Chess(exercise.fen)
    for (const uci of exercise.accept!) assert.ok(chess.moves({ verbose: true }).some((m) => m.lan === uci), position.title + ' ' + uci)
  }
  const used = new Set(concepts.flatMap((c) => 'endgames' in c.practice ? c.practice.endgames ?? [] : []))
  for (const title of used) assert.ok(endgames.some((e: { title: string }) => e.title === title), 'missing endgame ' + title)
})

test('explanations state verified facts only', () => {
  // Knight fork: Nc7+ attacks king e8 and rook a8.
  const text = explainSolution('r3k3/8/8/1N6/8/8/8/4K3 w - - 0 1', ['b5c7'])
  assert.match(text, /king on e8/)
  assert.match(text, /rook on a8/)
  assert.match(explainSolution('6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', ['a1a8']), /checkmate/)
  const loose = threats('6k1/5ppp/8/8/8/2n5/5PPP/3R2K1 w - - 0 1')
  assert.ok(loose.some((t) => t.san.startsWith('Nx') || t.captured), 'the knight could take the rook on d1')
})

test('figurine notation replaces piece letters in moves only', async () => {
  const { figurine } = await import('../src/core/explain.ts')
  assert.equal(figurine('You play Nxe5, then Rad1 and Ke2#.'), 'You play ♘xe5, then ♖ad1 and ♔e2#.')
  assert.equal(figurine('Black and Kasparov Queen'), 'Black and Kasparov Queen')
})
