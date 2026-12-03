import assert from 'node:assert/strict'
import test from 'node:test'
import type { AttemptEvent, GameEvent, Skill } from '../src/core/events.ts'
import { insights } from '../src/core/insights.ts'
import { buildProfile } from '../src/core/profile.ts'

const T0 = 1_700_000_000_000
let n = 0
const attempt = (skills: Skill[], success: boolean, difficulty: number, o: Partial<AttemptEvent> = {}): AttemptEvent => ({ type: 'attempt', id: 'a' + ++n, at: T0 + n * 60_000,
  item: 'puzzle:' + n, context: 'rated', family: 'puzzle', skills, difficulty, success, hints: 0, revealed: false, ...o })

test('a new player gets no claims, only an honest unknown list', () => {
  const result = insights(buildProfile([], T0))
  assert.equal(result.found.length, 0)
  assert.equal(result.unknown.length, 10)
  assert.equal(result.reference, null)
})

test('a clear gap between skills becomes a strength and a weakness with evidence', () => {
  // Mates solved well above the level; endgames failed well below it; plain tactics in between.
  const events = [
    ...Array.from({ length: 30 }, (_, i) => attempt(['tactics'], i % 2 === 0, 1200)),
    ...Array.from({ length: 30 }, () => attempt(['tactics', 'checkmates'], true, 1500)),
    ...Array.from({ length: 30 }, () => attempt(['tactics', 'endgames'], false, 900)),
  ]
  const profile = buildProfile(events, T0 + 1e8)
  const { found } = insights(profile)
  const mates = found.find((item) => item.skill === 'checkmates')
  const endgames = found.find((item) => item.skill === 'endgames')
  assert.equal(mates?.kind, 'strength')
  assert.equal(endgames?.kind, 'weakness')
  assert.match(endgames!.evidence, /counted results/)
})

test('a few results never produce a claim', () => {
  const events = Array.from({ length: 6 }, () => attempt(['tactics', 'endgames'], false, 900))
  assert.equal(insights(buildProfile(events, T0 + 1e7)).found.length, 0)
})

test('missed motifs in reviewed games become a weakness only with enough chances', () => {
  const game = (id: string, found: number, missed: number): GameEvent => ({ type: 'game', id, at: T0, mode: 'rated', rated: true, assisted: false, level: 1200, style: 'balanced',
    color: 'w', result: 0, termination: 'checkmate', startFen: 'start', moves: [], review: { depth: 10, counts: {}, averageLoss: 0.1, accuracy: 70, mistakes: [],
      motifs: { 'knight-fork': { found, missed } }, style: { captures: 0, checks: 0, sacrifices: 0, quiet: 0, pawnStorms: 0, trades: 0, moves: 30, endgameMoves: 0 } } })
  assert.equal(insights(buildProfile([game('g1', 0, 2)], T0)).found.length, 0, 'two chances are too few')
  const weak = insights(buildProfile([game('g1', 0, 3), game('g2', 1, 4)], T0)).found[0]
  assert.equal(weak.kind, 'weakness')
  assert.equal(weak.concept, 'forks')
  assert.match(weak.evidence, /Found 1 of 8/)
})

test('hint reliance is reported as a measured habit', () => {
  const events = Array.from({ length: 24 }, (_, i) => attempt(['tactics'], true, 1000, { context: 'practice', hints: i % 2 }))
  const habit = insights(buildProfile(events, T0 + 1e7)).found.find((item) => item.kind === 'habit')
  assert.match(habit!.evidence, /50% of 24 attempts/)
})
