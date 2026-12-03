import assert from 'node:assert/strict'
import test from 'node:test'
import { coachWarning } from '../src/feedback/coachWarning.ts'

const base = { before: 0.5, after: 0.5, allowsMate: false, warnAt: 0.2, sinceLast: 99 }

test('small slips pass without a word', () => {
  assert.equal(coachWarning({ ...base, after: 0.35 }), null)
})

test('a real mistake is named concretely: the piece that can be won and the move', () => {
  assert.equal(coachWarning({ ...base, after: 0.25, reply: { san: 'Bxf3', captured: 'n' } }), 'Careful: your opponent can win your knight with Bxf3. Want to take it back?')
  assert.equal(coachWarning({ ...base, after: 0.25, reply: { san: 'Qd5' } }), 'Careful: your opponent gets a strong answer: Qd5. Want to take it back?')
})

test('after a warning the coach stays quiet about smaller mistakes for a couple of moves', () => {
  assert.equal(coachWarning({ ...base, after: 0.25, sinceLast: 0 }), null)
  assert.equal(coachWarning({ ...base, after: 0.25, sinceLast: 1 }), null)
  assert.notEqual(coachWarning({ ...base, after: 0.25, sinceLast: 2 }), null)
})

test('a decided game is not nagged, but blunders and allowed mates always are', () => {
  assert.equal(coachWarning({ ...base, before: 0.95, after: 0.7 }), null)
  assert.equal(coachWarning({ ...base, before: 0.08, after: 0.01 }), null)
  assert.notEqual(coachWarning({ ...base, after: 0.1, sinceLast: 0 }), null)
  assert.equal(coachWarning({ ...base, before: 0.95, after: 0, allowsMate: true, sinceLast: 0, reply: { san: 'Qh7+' } }),
    'Careful: this lets your opponent force checkmate, starting with Qh7+. Want to take it back?')
})
