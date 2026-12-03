import assert from 'node:assert/strict'
import test from 'node:test'
import { endScene } from '../src/chess/gameEnd.ts'

test('back-rank mate: the winner, the escape squares, the boxed-in pawns and the score', () => {
  const fen = '3R2k1/5ppp/8/8/8/8/8/6K1 b - - 1 1'
  const scene = endScene(fen, 'w', { to: 'd8', san: 'Rd8#' })!
  assert.equal(scene.kind, 'win')
  assert.equal(scene.king, 'g8')
  assert.deepEqual(scene.attackers, ['d8'])
  assert.deepEqual([...scene.covered].sort(), ['f8', 'h8'])
  assert.deepEqual([...scene.blocked].sort(), ['f7', 'g7', 'h7'])
  assert.equal(scene.score, '1–0')
  assert.equal(scene.pattern, 'Back-rank mate')
  assert.equal(endScene(fen, 'b')!.kind, 'lose')
})

test('smothered mate is named only when the king is walled in by its own pieces', () => {
  assert.equal(endScene('6rk/5Npp/8/8/8/8/8/6K1 b - - 0 1', 'w')!.pattern, 'Smothered mate')
  // Scholar's mate: a mate, but no pattern we can name for certain.
  const scholar = endScene('r1bqkb1r/pppp1Qpp/2n2n2/4p3/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 0 4', 'w')!
  assert.equal(scholar.kind, 'win')
  assert.equal(scholar.pattern, undefined)
})

test('stalemate: a draw with no check, and every square around the king covered', () => {
  const scene = endScene('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1', 'w')!
  assert.equal(scene.kind, 'stalemate')
  assert.equal(scene.score, '½–½')
  assert.deepEqual(scene.attackers, [])
  assert.deepEqual([...scene.covered].sort(), ['g7', 'g8', 'h7'])
})

test('a game that is not over has no end scene', () => {
  assert.equal(endScene('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', 'w'), null)
})
