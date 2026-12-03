import assert from 'node:assert/strict'
import test from 'node:test'
import type { GameEvent } from '../src/core/events.ts'
import { milestones } from '../src/core/milestones.ts'
import { defaultPrefs } from '../src/core/prefs.ts'
import { buildProfile } from '../src/core/profile.ts'
import { concepts } from '../src/content/concepts.ts'

const T0 = 1_700_000_000_000
const game = (i: number, result: 0 | 1): GameEvent => ({ type: 'game', id: 'g' + i, at: T0 + i * 3_600_000, mode: 'rated', rated: true, assisted: false, level: 1200,
  style: 'balanced', color: 'w', result, termination: 'checkmate', startFen: 'start', moves: [] })

test('a new player has nothing reached and a ladder up to the target', () => {
  const prefs = { ...defaultPrefs, goals: { ...defaultPrefs.goals, target: 1500, focus: ['defense'] } }
  const { list, goal } = milestones(buildProfile([], T0), prefs, concepts)
  assert.equal(list.filter((item) => item.reached).length, 0)
  assert.equal(goal?.title, 'Playing Elo 1500')
  assert.ok(list.some((item) => item.id === 'measure-defense'), 'focus goals add a measurement milestone')
  assert.equal(list.at(-1)?.title, 'Playing Elo 1500')
})

test('rated games reach milestones with the date they happened', () => {
  const prefs = { ...defaultPrefs, goals: { ...defaultPrefs.goals, target: 2000 } }
  const profile = buildProfile([game(1, 1), game(2, 1), game(3, 1), game(4, 1)], T0 + 1e8)
  const { list } = milestones(profile, prefs, concepts)
  const first = list.find((item) => item.id === 'first-rated')!
  assert.equal(first.reached, true)
  assert.equal(first.reachedAt, T0 + 3_600_000)
  assert.equal(list.find((item) => item.id === 'elo-measured')?.reached, true)
  assert.ok(list.findIndex((item) => !item.reached) > list.findIndex((item) => item.reached), 'reached come first')
})

test('without a target the next two hundreds are offered, never a reached claim from a prior', () => {
  const profile = buildProfile([{ type: 'placement', id: 'p', at: T0, method: 'known', rating: 1430, rd: 150 }], T0)
  const { list, goal } = milestones(profile, defaultPrefs, concepts)
  assert.equal(goal, undefined)
  assert.deepEqual(list.filter((item) => item.id.startsWith('elo-') && item.id !== 'elo-measured').map((item) => item.title), ['Playing Elo 1500', 'Playing Elo 1600'])
  assert.ok(list.every((item) => !item.reached))
})
