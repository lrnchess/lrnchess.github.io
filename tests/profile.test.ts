import assert from 'node:assert/strict'
import test from 'node:test'
import type { AttemptEvent, GameEvent, LearningEvent, Skill } from '../src/core/events.ts'
import { counts, decodeEvent, stamp } from '../src/core/events.ts'
import { buildProfile, conceptState, reviewCards } from '../src/core/profile.ts'
import { driftRd, expectedScore, RD_MAX } from '../src/core/rating.ts'

const DAY = 86_400_000
const T0 = 1_700_000_000_000
function random(seed: number) {
  return () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32)
}
/** A simulated player of true strength `truth` attempting distinct items around their level. */
function attempts(truth: number, count: number, o: { skills?: Skill[]; seed?: number; prefix?: string; offset?: number; hints?: number; start?: number; family?: string } = {}) {
  const next = random(o.seed ?? 7)
  return Array.from({ length: count }, (_, index): AttemptEvent => {
    const difficulty = Math.round(truth + (o.offset ?? 0) + (next() - 0.5) * 600)
    return { type: 'attempt', id: (o.prefix ?? 'p') + index, at: (o.start ?? T0) + index * 60_000, item: (o.prefix ?? 'puzzle:') + index,
      context: 'practice', family: o.family ?? 'puzzle', skills: o.skills ?? ['tactics'], difficulty, success: next() < expectedScore(truth, difficulty),
      hints: o.hints ?? 0, revealed: false }
  })
}
const game = (index: number, result: 1 | 0.5 | 0, level: number, rated = true): GameEvent => ({ type: 'game', id: 'g' + index + level + rated, at: T0 + index * DAY,
  mode: rated ? 'rated' : 'coach', rated, assisted: !rated, level, style: 'balanced', color: 'w', result, termination: 'mate', startFen: 'startpos', moves: [] })

test('ratings converge on the true strength and uncertainty narrows', () => {
  for (const truth of [600, 1200, 1900]) {
    const early = buildProfile(attempts(truth, 10, { seed: truth }), T0 + DAY).puzzle
    const late = buildProfile(attempts(truth, 200, { seed: truth }), T0 + DAY).puzzle
    assert.ok(Math.abs(late.rating! - truth) < 120, truth + ' estimated as ' + late.rating)
    assert.ok(late.rd < early.rd && early.rd < RD_MAX)
    assert.ok(late.low! <= truth && truth <= late.high!)
    assert.equal(late.status, 'established')
  }
})

test('simulated player: complete beginner gets an honest low estimate, not a default', () => {
  const placement: LearningEvent = { type: 'placement', id: 'pl', at: T0, method: 'beginner', rating: 400, rd: 250 }
  const profile = buildProfile([placement, ...attempts(350, 40, { seed: 2 })], T0 + DAY)
  assert.ok(profile.puzzle.rating! < 600, 'beginner puzzle rating ' + profile.puzzle.rating)
  // "I'm a beginner" is only a prior: no playing number is shown until games are played.
  assert.equal(profile.playing.status, 'unassessed')
  assert.equal(profile.playing.rating, null)
  assert.equal(profile.skills.endgames.status, 'unassessed')
})

test('a stated rating shows a wide provisional range before any games', () => {
  const placement: LearningEvent = { type: 'placement', id: 'pk', at: T0, method: 'known', rating: 1500, rd: 200 }
  const profile = buildProfile([placement], T0 + DAY)
  assert.equal(profile.playing.status, 'provisional')
  assert.ok(profile.playing.low! <= 1100 && profile.playing.high! >= 1900, 'range ' + profile.playing.low + '–' + profile.playing.high)
})

test('simulated player: strong openings with weak endgames, and strong calculation with poor defense', () => {
  const events = [...attempts(1400, 40, { skills: ['openings'], prefix: 'o', seed: 3 }), ...attempts(700, 40, { skills: ['endgames'], prefix: 'e', seed: 4 }),
    ...attempts(1600, 40, { skills: ['calculation'], prefix: 'c', seed: 5 }), ...attempts(800, 40, { skills: ['defense'], prefix: 'd', seed: 6 })]
  const { skills } = buildProfile(events, T0 + DAY)
  assert.ok(skills.openings.rating! - skills.endgames.rating! > 300)
  assert.ok(skills.calculation.rating! - skills.defense.rating! > 300)
  assert.equal(skills.visualization.rating, null)
})

test('simulated player: heavy hint user is not rated on assisted work, and the share is measured', () => {
  const events = [...attempts(1000, 30, { seed: 8 }), ...attempts(1000, 60, { seed: 9, prefix: 'h', hints: 3 }).map((a) => ({ ...a, success: true }))]
  const profile = buildProfile(events, T0 + DAY)
  assert.equal(profile.puzzle.samples, 30)
  assert.ok(Math.abs(profile.assistedShare! - 60 / 90) < 1e-9)
})

test('simulated player: returning after a year gets a wider, provisional estimate', () => {
  const events = attempts(1200, 150, { seed: 11 })
  assert.equal(buildProfile(events, T0 + DAY).puzzle.status, 'established')
  const back = buildProfile(events, T0 + 400 * DAY).puzzle
  assert.equal(back.status, 'provisional')
  assert.ok(driftRd(50, 365) > 200)
})

test('simulated player: advanced player is not capped', () => {
  const profile = buildProfile(attempts(2300, 200, { seed: 12, offset: 0 }), T0 + DAY)
  assert.ok(profile.puzzle.rating! > 2100, 'advanced estimated as ' + profile.puzzle.rating)
})

test('simulated player: too little evidence shows no number', () => {
  const profile = buildProfile(attempts(1200, 4, { seed: 13 }), T0 + DAY)
  assert.equal(profile.puzzle.rating, null)
  assert.equal(profile.puzzle.status, 'provisional')
  assert.equal(profile.skills.tactics.rating, null)
})

test('simulated player: inflation attempts (repeats, reveals, farming, lesson clicks, tampering) do not inflate', () => {
  const real = attempts(1000, 60, { seed: 14 })
  const base = buildProfile(real, T0 + DAY).puzzle.rating!
  const repeats = real.map((a) => ({ ...a, id: a.id + 'r', success: true, at: a.at + DAY }))
  const revealed = attempts(1000, 30, { seed: 15, prefix: 'rv' }).map((a) => ({ ...a, success: true, revealed: true }))
  const lessons = attempts(1000, 30, { seed: 16, prefix: 'l' }).map((a) => ({ ...a, success: true, context: 'lesson' as const }))
  assert.equal(buildProfile([...real, ...repeats, ...revealed, ...lessons], T0 + 3 * DAY).puzzle.rating, base)
  const farm = Array.from({ length: 300 }, (_, i): AttemptEvent => ({ ...real[0], id: 'f' + i, item: 'puzzle:farm' + i, difficulty: base - 500, success: true, at: T0 + DAY + i }))
  assert.ok(buildProfile([...real, ...farm], T0 + 3 * DAY).puzzle.rating! - base < 80)
  assert.equal(decodeEvent({ ...real[0], difficulty: 9000 }), null, 'impossible difficulty is rejected')
  assert.equal(decodeEvent({ ...real[0], at: Date.now() + 10 * DAY }), null, 'future timestamps are rejected')
  assert.equal(decodeEvent({ ...real[0], skills: ['hacking'] }), null)
  assert.ok(decodeEvent({ ...real[0] }), 'a valid event decodes')
})

test('practice never changes the playing Elo; only rated unassisted games do', () => {
  const rated = [game(1, 1, 1000), game(2, 1, 1000), game(3, 0.5, 1000), game(4, 1, 1000)]
  const coach = [game(5, 0, 1000, false), game(6, 0, 1000, false)]
  const withPractice = buildProfile([...rated, ...coach, ...attempts(1500, 200)], T0 + 10 * DAY)
  const gamesOnly = buildProfile(rated, T0 + 10 * DAY)
  assert.equal(withPractice.playing.rating, gamesOnly.playing.rating)
  assert.equal(withPractice.playing.samples, 4)
  assert.ok(gamesOnly.playing.rating! > 1000)
  assert.equal(buildProfile(attempts(1500, 200), T0 + DAY).playing.rating, null)
})

test('a stated rating is a provisional prior with a wide range until games confirm it', () => {
  const profile = buildProfile([{ type: 'placement', id: 'k', at: T0, method: 'known', rating: 1500, rd: 200 }], T0 + DAY)
  assert.equal(profile.playing.rating, 1500)
  assert.equal(profile.playing.status, 'provisional')
  assert.equal(profile.playing.low, 1100)
  assert.equal(profile.playing.high, 1900)
  const three = buildProfile([{ type: 'placement', id: 'k', at: T0, method: 'known', rating: 1500, rd: 200 }, game(1, 0, 1000), game(2, 0, 1000), game(3, 0, 1100)], T0 + 5 * DAY)
  assert.ok(three.playing.rating! < 1300, 'losses to weaker opponents pull a stated rating down: ' + three.playing.rating)
})

test('concept mastery, retention due and review states', () => {
  const ev = (stage: 'mastery' | 'retention' | 'guided', success: boolean, at: number): LearningEvent => ({ type: 'concept', id: stage + at, at, concept: 'fork', stage, success })
  const learning = buildProfile([ev('guided', true, T0)], T0).concepts.get('fork')
  assert.equal(conceptState(learning, T0), 'learning')
  const mastered = buildProfile([ev('mastery', true, T0)], T0).concepts.get('fork')!
  assert.equal(conceptState(mastered, T0 + DAY), 'mastered')
  assert.equal(conceptState(mastered, T0 + 4 * DAY), 'review', 'first retention check after 3 days')
  const kept = buildProfile([ev('mastery', true, T0), ev('retention', true, T0 + 4 * DAY)], T0).concepts.get('fork')!
  assert.equal(conceptState(kept, T0 + 8 * DAY), 'mastered', 'the interval grows after a successful check')
  assert.equal(conceptState(undefined, T0), 'unassessed')
})

test('saved mistakes follow the spaced schedule and reset on a lapse', () => {
  const mistake: LearningEvent = { type: 'mistake', id: 'm', at: T0, fen: 'x', played: 'e2e4', best: 'd2d4', bestLine: [] }
  const [card] = reviewCards([mistake], [{ type: 'review', id: 'r1', at: T0 + 5 * 3_600_000, card: 'm', success: true }])
  assert.equal(card.step, 1)
  assert.equal(card.due, T0 + 5 * 3_600_000 + DAY)
  const [lapsed] = reviewCards([mistake], [{ type: 'review', id: 'r1', at: T0 + 1, card: 'm', success: true }, { type: 'review', id: 'r2', at: T0 + 2, card: 'm', success: false }])
  assert.equal(lapsed.step, 0)
  assert.equal(lapsed.lapses, 1)
})

test('puzzle attempts from before the 0.1.3 fix are kept but not counted; new ones are stamped and count', () => {
  const base = { type: 'attempt', id: 'a1', at: 1_780_000_000_000, context: 'rated', family: 'puzzle', skills: ['tactics'], success: true, hints: 0, revealed: false } as const
  const old = decodeEvent({ ...base, item: 'puzzle:00008' })!
  assert.ok(old && !counts(old))
  const fresh = decodeEvent(stamp({ ...base, item: 'puzzle:00008' }))!
  assert.ok(fresh && counts(fresh))
  assert.ok(counts(decodeEvent({ ...base, item: 'threat:12', family: 'find-threat' })!))
  assert.equal(stamp({ ...base, item: 'threat:12' }).v, undefined)
  assert.equal(decodeEvent({ ...base, item: 'puzzle:00008', v: 3 }), null)
})
