import assert from 'node:assert/strict'
import test from 'node:test'
import { Chess } from 'chess.js'
import { castleOntoRook, isLightSquare } from '../src/chess/rules.ts'

test('king onto its own rook finds the castling move on that side, and nothing else', () => {
  const game = new Chess('r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R w KQkq - 0 1')
  const moves = game.moves({ square: 'e1', verbose: true })
  assert.equal(castleOntoRook(moves, 'e1', 'h1')?.to, 'g1')
  assert.equal(castleOntoRook(moves, 'e1', 'a1')?.to, 'c1')
  assert.equal(castleOntoRook(moves, 'e1', 'h8'), undefined)
  const noRights = new Chess('r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R w - - 0 1').moves({ square: 'e1', verbose: true })
  assert.equal(castleOntoRook(noRights, 'e1', 'h1'), undefined)
})

test('square colours: a1 and h8 dark, h1 and a8 light, e4 light, d4 dark', () => {
  assert.deepEqual(['a1', 'h8', 'd4'].map(isLightSquare), [false, false, false])
  assert.deepEqual(['h1', 'a8', 'e4'].map(isLightSquare), [true, true, true])
})
