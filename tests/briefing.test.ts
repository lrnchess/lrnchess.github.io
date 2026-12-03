import assert from 'node:assert/strict'
import test from 'node:test'
import { briefing } from '../src/core/briefing.ts'
import type { GameEvent, GameMistake } from '../src/core/events.ts'
import { buildProfile } from '../src/core/profile.ts'

const T0 = 1_700_000_000_000
const mistake = (ply: number): GameMistake => ({ ply, fen: 'x', played: 'e2e4', best: 'd2d4', bestLine: [], loss: 0.2, grade: 'mistake' })
const game = (i: number, result: 0 | 1, plies: number[]): GameEvent => ({ type: 'game', id: 'g' + i, at: T0 + i * 3_600_000, mode: 'rated', rated: true, assisted: false,
  level: 1200, style: 'balanced', color: 'w', result, termination: 'checkmate', startFen: 'start', moves: Array(40).fill('e2e4'),
  review: { depth: 10, counts: {}, averageLoss: 0.1, accuracy: 70, mistakes: plies.map(mistake), motifs: {}, style: { captures: 0, checks: 0, sacrifices: 0, quiet: 0, pawnStorms: 0, trades: 0, moves: 20, endgameMoves: 0 } } })

test('with no games the coach admits it knows nothing yet', () => {
  assert.match(briefing(buildProfile([], T0), 800).join(' '), /don’t know your games yet/)
})

test('results, opponent gap and the mistake cluster come from the games themselves', () => {
  const events = [game(1, 1, [4, 8]), game(2, 0, [6, 50]), game(3, 1, [10, 12]), game(4, 1, [])]
  const lines = briefing(buildProfile(events, T0 + 1e8), 1500).join(' ')
  assert.match(lines, /last 4 rated games: 3 wins, 0 draws, 1 loss/)
  assert.match(lines, /5 of your 6 mistakes in reviewed games came moves 1–10/)
  assert.match(lines, /about 1500; your estimate is \d+/)
})
