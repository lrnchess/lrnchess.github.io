import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { Chess } from 'chess.js'
import { concepts } from '../src/content/concepts.ts'
import { buildProfile } from '../src/core/profile.ts'
import { skills } from '../src/core/events.ts'
import type { Exercise } from '../src/features/train/exercises.ts'
import { conceptFamily, families, skillCheck } from '../src/features/train/families.ts'
import type { Family } from '../src/features/train/families.ts'

// The data loader fetches /data/*.json; serve the shipped files instead.
globalThis.fetch = (async (url: string) => new Response(readFileSync('public' + String(url).replace(/^.*?\/data\//, '/data/')))) as typeof fetch

const uciMove = (chess: Chess, uci: string) => chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })

/** What the player sees must make sense: their side to move, a live position, a legal answer, a prompt naming them. */
function check(exercise: Exercise, where: string) {
  if (exercise.kind !== 'line') return
  const chess = new Chess(exercise.fen)
  if (exercise.setup) uciMove(chess, exercise.setup)
  assert.equal(chess.turn(), exercise.orientation, where + ': board faces the side that is not to move')
  assert.ok(!chess.isGameOver(), where + ': the position is already finished')
  const side = chess.turn() === 'w' ? 'White' : 'Black', other = side === 'White' ? 'Black' : 'White'
  assert.ok(!exercise.prompt.includes(other) || exercise.prompt.includes(side), where + ': the prompt names the wrong side: ' + exercise.prompt)
  const legal = new Set(chess.moves({ verbose: true }).map((move) => move.lan))
  for (const uci of exercise.accept ?? []) assert.ok(legal.has(uci), where + ': accepts an illegal move ' + uci)
  for (const uci of exercise.line) assert.ok(uciMove(chess, uci), where + ': illegal solution move ' + uci)
}

async function run(family: Family, profile = buildProfile([])) {
  const context = { profile, challenge: 0, seen: new Set<string>(), index: 0, orientation: 'w' as const, seed: 7 }
  for (let index = 0; index < Math.min(family.length, 6); index++) {
    const exercise = await family.make({ ...context, index })
    if (exercise) check(exercise, family.id + ' #' + index)
  }
}

test('every training family produces exercises the player can actually solve', async () => {
  for (const family of families) await run(family)
})

test('every skill check and every concept stage produces solvable exercises', async () => {
  for (const skill of skills) { const family = skillCheck(skill); if (family) await run(family) }
  for (const concept of concepts) for (const stage of ['guided', 'independent', 'mastery', 'retention'] as const) {
    const family = conceptFamily(concept.id, stage)
    if (family) await run(family)
  }
})

test('a lesson that is not about mating never shows a mate puzzle (Lichess "opening" only means early in the game)', async () => {
  for (const concept of concepts.filter((item) => 'themes' in item.practice && !item.skills.includes('checkmates'))) {
    const family = conceptFamily(concept.id, 'guided')!
    for (let index = 0; index < 6; index++) {
      const exercise = await family.make({ profile: buildProfile([]), challenge: 0, seen: new Set(), index, orientation: 'w', seed: index * 13 })
      assert.ok(exercise && !exercise.themes.some((theme) => theme.startsWith('mate')), concept.id + ' gave a mate puzzle')
    }
  }
})

test('puzzles missed inside a lesson come back in Repetition (attempt keys carry a :check suffix)', async () => {
  const [puzzle] = JSON.parse(readFileSync('public/data/puzzles.json', 'utf8')) as { id: string }[]
  const miss = { type: 'attempt', id: 'm1', at: Date.now() - 60_000, item: 'puzzle:' + puzzle.id + ':check', context: 'lesson', family: 'puzzle',
    skills: ['tactics'], success: false, hints: 0, revealed: false, v: 2 } as const
  const repetition = families.find((family) => family.id === 'repetition')!
  const exercise = await repetition.make({ profile: buildProfile([miss]), challenge: 0, seen: new Set(), index: 0, orientation: 'w', seed: 1 })
  assert.equal(exercise?.key, 'puzzle:' + puzzle.id)
})
