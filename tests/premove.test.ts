import assert from 'node:assert/strict'
import test from 'node:test'
import { premoveReach } from '../src/chess/rules.ts'

test('premoves follow how each piece moves, ignoring what is in the way', () => {
  assert.equal(premoveReach('n', 'w', 'b1', 'd2'), true)
  assert.equal(premoveReach('n', 'w', 'b1', 'b3'), false)
  assert.equal(premoveReach('b', 'w', 'c1', 'h6'), true)
  assert.equal(premoveReach('r', 'b', 'a8', 'a1'), true)
  assert.equal(premoveReach('q', 'w', 'd1', 'e3'), false)
  assert.equal(premoveReach('k', 'w', 'e1', 'g1'), true)
  assert.equal(premoveReach('k', 'w', 'e1', 'h1'), true)
  assert.equal(premoveReach('k', 'w', 'e2', 'g2'), false)
})

test('pawns premove forward, two from the start, or diagonally (a capture that may become possible)', () => {
  assert.equal(premoveReach('p', 'w', 'e2', 'e4'), true)
  assert.equal(premoveReach('p', 'w', 'e3', 'e5'), false)
  assert.equal(premoveReach('p', 'w', 'e4', 'd5'), true)
  assert.equal(premoveReach('p', 'b', 'e7', 'e5'), true)
  assert.equal(premoveReach('p', 'b', 'e7', 'e8'), false)
})
