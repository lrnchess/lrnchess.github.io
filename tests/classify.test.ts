import assert from 'node:assert/strict'
import test from 'node:test'
import { Chess } from 'chess.js'
import { classifyMove } from '../src/feedback/classifyMove.ts'
import { inBook } from '../src/feedback/evidence.ts'
import type { AnalysisLine, AnalysisResult, EvaluationScore } from '../src/engine/types.ts'

const D = 12
const cp = (centipawns: number): EvaluationScore => ({ kind: 'cp', centipawns })
function line(fen: string, ucis: string[], score: EvaluationScore, rank: number): AnalysisLine {
  const chess = new Chess(fen)
  return { rank, score, steps: ucis.map((uci) => { const m = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }); return { uci, san: m.san, fen: chess.fen() } }) }
}
function result(fen: string, lines: [string[], number][]): AnalysisResult {
  const built = lines.map(([ucis, score], i) => line(fen, ucis, cp(score), i + 1))
  return { fen, source: 'stockfish', reachedDepth: D, bestMove: built[0].steps[0].uci, score: built[0].score, lines: built }
}
function evidence(fen: string, uci: string, before: AnalysisResult, after: AnalysisResult | ((afterFen: string) => AnalysisResult), extra = {}) {
  const move = new Chess(fen).move({ from: uci.slice(0, 2), to: uci.slice(2, 4) })
  return classifyMove({ record: { id: 0, move, terminal: null }, depth: D, before, after: typeof after === 'function' ? after(move.after) : after, ...extra })
}
const START = new Chess().fen()

test('book: a named opening move from the Lichess book is Book', () => {
  const before = result(START, [[['e2e4'], 30], [['d2d4'], 25]])
  const book = { [START.split(' ').slice(0, 4).join(' ')]: ['e2e4'] }
  const feedback = evidence(START, 'e2e4', before, (fen) => result(fen, [[['e7e5'], 30]]), { verifyOpening: (m: never) => inBook(book, m) })
  assert.equal(feedback.classification, 'book')
})

test('best, great, excellent, good, inaccuracy, mistake and blunder follow expected-score loss', () => {
  const cases: [string, number, number, string][] = [
    // played, eval after (White view), unused, expected. Within 0.5 percentage points of the best counts as best.
    ['e2e4', 30, 20, 'best'],
    ['d2d4', 25, 300, 'best'],
    ['d2d3', 15, 300, 'excellent'],
    ['g1f3', -10, 300, 'good'],
    ['b1c3', -60, 300, 'inaccuracy'],
    ['a2a4', -150, 300, 'mistake'],
    ['f2f3', -400, 300, 'blunder'],
  ]
  for (const [played, afterEval, , expected] of cases) {
    const before = result(START, [[['e2e4'], 30], [['d2d4'], 25], [['g1f3'], 20]])
    const feedback = evidence(START, played, before, (fen) => result(fen, [[[new Chess(fen).moves({ verbose: true })[0].lan], afterEval]]))
    assert.equal(feedback.classification, expected, played + ' at ' + afterEval)
  }
})

test('great: the only good move, with the second choice far worse', () => {
  const before = result(START, [[['e2e4'], 200], [['d2d4'], -200]])
  assert.equal(evidence(START, 'e2e4', before, (fen) => result(fen, [[['e7e5'], 200]])).classification, 'great')
})

test('brilliant: a sound piece sacrifice the engine still rates as best', () => {
  const fen = '4k3/1p6/8/8/3N4/8/8/R3K3 w - - 0 1'
  const before = result(fen, [[['d4c6', 'b7c6', 'a1a8', 'e8d7'], 480], [['a1a7', 'e8d8'], 300]])
  const feedback = evidence(fen, 'd4c6', before, (after) => result(after, [[['b7c6', 'a1a8', 'e8d7', 'a8a7'], 480]]))
  assert.equal(feedback.classification, 'brilliant')
  assert.ok(feedback.brilliantLine?.length)
})

test('no Brilliant when the sacrifice loses evaluation, and unrated when searches are incomplete', () => {
  const fen = '4k3/1p6/8/8/3N4/8/8/R3K3 w - - 0 1'
  const before = result(fen, [[['a1a7', 'e8d8'], 480], [['d4c6', 'b7c6'], 150]])
  const feedback = evidence(fen, 'd4c6', before, (after) => result(after, [[['b7c6', 'a1a8', 'e8d7', 'a8a7'], 150]]))
  assert.notEqual(feedback.classification, 'brilliant')
  const shallow = { ...before, reachedDepth: D - 2 }
  assert.equal(evidence(fen, 'a1a7', shallow, (after) => result(after, [[['e8d8'], 480]])).classification, 'unrated')
})
