import assert from 'node:assert/strict'
import test from 'node:test'
import { fewest, fresh, guarded, levels, moves, pieces, play, stars, won } from '../src/features/learn/pieceGames.ts'

test('every mini game can be cleared, with the fewest moves worked out by search', () => {
  const best = Object.fromEntries(pieces.flatMap(({ id }) => levels[id].map((level, game) => [id + game, fewest(level, game, id)])))
  assert.deepEqual(best, { r0: 3, r1: 6, b0: 4, b1: 3, q0: 6, q1: 5, k0: 6, k1: 8, n0: 3, n1: 4, p0: 5, p1: 8 })
})

test('pieces move by their own rules: sliders stop at the first piece, pawns capture only diagonally', () => {
  const rook = fresh(levels.r[0], 'r')
  assert.ok(moves(rook).includes('a5') && !moves(rook).includes('a6'), 'the rook is blocked by the pawn it can capture')
  const pawn = fresh({ w: 'e2', t: ['e3', 'd3'] }, 'p')
  assert.deepEqual(moves(pawn), ['d3'], 'a pawn straight ahead blocks; the diagonal one can be captured')
})

test('guarded squares: the guard piece and black pawns, only in the second game', () => {
  const s = fresh(levels.r[1], 'r')
  assert.equal(guarded(s, 0).size, 0)
  assert.ok(guarded(s, 1).has('c2') && guarded(s, 1).has('b5'), 'the bishop on d3 guards c2; the pawn on c6 guards b5')
})

test('a pawn that reaches the far side becomes a queen, and promotion games need it', () => {
  let s = fresh({ w: 'a6', t: [], promote: true }, 'p')
  assert.equal(won(s, { w: 'a6', t: [], promote: true }), false)
  s = play(play(s, 'a7'), 'a8')
  assert.ok(s.queen && won(s, { w: 'a6', t: [], promote: true }))
})

test('stars: three for the fewest moves, two for up to two more, one otherwise', () => {
  assert.deepEqual([stars(3, 3), stars(5, 3), stars(6, 3)], [3, 2, 1])
})

test('saved stars load back, and anything malformed is dropped', async () => {
  const { decodePrefs } = await import('../src/core/prefs.ts')
  assert.deepEqual(decodePrefs({ pieceGames: { r0: 3, b1: 2, x9: 3, q0: 7 } }).pieceGames, { r0: 3, b1: 2 })
  assert.deepEqual(decodePrefs({}).pieceGames, {})
})
