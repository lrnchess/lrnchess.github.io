import assert from 'node:assert/strict'
import test from 'node:test'
import { adaptiveOffset, chooseMethod, dailyPlan, pickPuzzle, recommend, struggling, wilson } from '../src/core/adaptive.ts'
import type { Puzzle } from '../src/core/adaptive.ts'
import { coachPolicy, say } from '../src/core/coach.ts'
import type { AttemptEvent, GameEvent, LearningEvent } from '../src/core/events.ts'
import { decodePrefs, defaultPrefs } from '../src/core/prefs.ts'
import { buildProfile } from '../src/core/profile.ts'
import { concepts, validateConceptGraph } from '../src/content/concepts.ts'

const T0 = 1_700_000_000_000, DAY = 86_400_000
const attempt = (i: number, o: Partial<AttemptEvent>): AttemptEvent => ({ type: 'attempt', id: 'a' + i, at: T0 + i * 1000, item: 'puzzle:' + i,
  context: 'practice', family: 'puzzle', skills: ['tactics'], difficulty: 1000, success: true, hints: 0, revealed: false, ...o })

test('the concept graph is valid and covers every stage', () => {
  assert.deepEqual(validateConceptGraph(), [])
  assert.ok(concepts.length >= 30)
})

test('recommendations differ between players and always carry real reasons', () => {
  const prefs = defaultPrefs
  const beginner = buildProfile([{ type: 'placement', id: 'p', at: T0, method: 'beginner', rating: 400, rd: 250 }], T0)
  const top = recommend(beginner, prefs, concepts, T0)[0]
  assert.equal(top.concept.stage, 'fundamentals', 'a beginner starts with fundamentals, got ' + top.concept.id)
  assert.ok(top.reasons.length > 0)

  // A 1300 player who keeps failing fork puzzles and missed forks in reviewed games.
  const forkMisses = Array.from({ length: 10 }, (_, i) => attempt(i, { themes: ['fork'], success: i < 2, difficulty: 1200 }))
  const strong = Array.from({ length: 30 }, (_, i) => attempt(100 + i, { themes: ['mateIn1'], success: true, difficulty: 1300 }))
  const reviewed = (id: string): GameEvent => ({ type: 'game', id, at: T0, mode: 'rated', rated: true, assisted: false, level: 1300, style: 'balanced', color: 'w', result: 0,
    termination: 'mate', startFen: 'x', moves: [], review: { depth: 10, counts: {}, averageLoss: 0.1, accuracy: 70, mistakes: [], motifs: { 'knight-fork': { found: 0, missed: 2 } },
      style: { captures: 0, checks: 0, sacrifices: 0, quiet: 0, pawnStorms: 0, trades: 0, moves: 30, endgameMoves: 0 } } })
  const tactician = buildProfile([{ type: 'placement', id: 'p', at: T0, method: 'known', rating: 1300, rd: 150 }, ...forkMisses, ...strong, reviewed('g1'), reviewed('g2')], T0)
  const ranked = recommend(tactician, prefs, concepts, T0)
  const forks = ranked.find((item) => item.concept.id === 'forks')!
  assert.ok(ranked.indexOf(forks) < 3, 'forks should rank near the top, was ' + ranked.indexOf(forks))
  assert.ok(forks.reasons.some((reason) => reason.text.includes('2 of 10')))
  assert.ok(forks.reasons.some((reason) => reason.text.includes('missed this 4 times across 2 games')))
})

test('focus goals change recommendations', () => {
  const profile = buildProfile([{ type: 'placement', id: 'p', at: T0, method: 'known', rating: 1200, rd: 150 }], T0)
  const endgamer = recommend(profile, { ...defaultPrefs, goals: { ...defaultPrefs.goals, focus: ['endgames'] } }, concepts, T0)
  assert.equal(endgamer[0].concept.stage, 'endgames')
})

test('mastered concepts drop out until a retention check is due', () => {
  const events: LearningEvent[] = [{ type: 'concept', id: 'm', at: T0, concept: 'forks', stage: 'mastery', success: true }]
  const soon = recommend(buildProfile(events, T0 + DAY), defaultPrefs, concepts, T0 + DAY).find((item) => item.concept.id === 'forks')!
  assert.equal(soon.state, 'mastered')
  assert.ok(soon.score < 0)
  const later = recommend(buildProfile(events, T0 + 5 * DAY), defaultPrefs, concepts, T0 + 5 * DAY).find((item) => item.concept.id === 'forks')!
  assert.equal(later.state, 'review')
})

test('daily plan follows the order and fits the time available', () => {
  const events: LearningEvent[] = [{ type: 'mistake', id: 'm1', at: T0, fen: 'x', played: 'a2a3', best: 'a2a4', bestLine: [] }]
  for (const minutes of [5, 10, 15, 30, 60]) {
    const plan = dailyPlan(buildProfile(events, T0 + DAY), defaultPrefs, concepts, T0 + DAY, minutes)
    const total = plan.reduce((sum, task) => sum + task.minutes, 0)
    assert.ok(total <= minutes + 1, minutes + ' minutes planned as ' + total)
    assert.equal(plan[0].kind, 'review-mistakes')
    const order = ['review-mistakes', 'retention', 'learn', 'guided', 'independent', 'applied']
    assert.deepEqual(plan.map((task) => order.indexOf(task.kind)), plan.map((task) => order.indexOf(task.kind)).sort((a, b) => a - b))
    assert.ok(plan.every((task) => task.reason.length > 10))
  }
  assert.ok(dailyPlan(buildProfile([], T0), defaultPrefs, concepts, T0, 30).some((task) => task.kind === 'applied'))
})

test('adaptive difficulty moves gradually and struggle is detected', () => {
  const wins = Array.from({ length: 8 }, (_, i) => attempt(i, { success: true }))
  const losses = Array.from({ length: 8 }, (_, i) => attempt(i, { success: false }))
  assert.ok(adaptiveOffset(wins) > 0 && adaptiveOffset(wins) <= 100)
  assert.ok(adaptiveOffset(losses) < 0 && adaptiveOffset(losses) >= -150)
  assert.equal(adaptiveOffset(wins.slice(0, 2)), 0, 'no change on tiny samples')
  assert.equal(struggling(losses.map((a) => ({ ...a, concept: 'pins' })), 'pins'), true)
  assert.equal(struggling(wins.map((a) => ({ ...a, concept: 'pins' })), 'pins'), false)
})

test('puzzle picking honours theme, rating window and never repeats seen items', () => {
  const puzzles: Puzzle[] = Array.from({ length: 50 }, (_, i) => ({ id: 'p' + i, fen: '', moves: [], rating: 600 + i * 40, themes: i % 2 ? ['fork'] : ['pin'], url: '', openings: [] }))
  const seen = new Set(['p21', 'p23', 'p25'])
  for (let seed = 0; seed < 20; seed++) {
    const pick = pickPuzzle(puzzles, { themes: ['fork'], target: 1500, exclude: seen, seed })!
    assert.ok(pick.themes.includes('fork') && !seen.has(pick.id) && Math.abs(pick.rating - 1500) <= 200, 'nearest unseen fork within the widened window')
  }
  assert.equal(pickPuzzle(puzzles, { themes: ['skewer'], target: 1000 }), undefined)
})

test('teaching experiments explore untested methods, then prefer the measured best', () => {
  assert.equal(chooseMethod([]), 'explanation')
  const tried = (method: AttemptEvent['method'], solved: number, total: number) => Array.from({ length: total }, (_, i) => attempt(i, { method, success: i < solved, item: method! + i }))
  const data = [...tried('explanation', 1, 6), ...tried('visual', 6, 6), ...tried('guided', 3, 6), ...tried('comparison', 2, 6), ...tried('repetition', 2, 6), ...tried('play-it-out', 1, 6)]
  assert.equal(chooseMethod(data), 'visual')
  assert.notEqual(chooseMethod(data, [], 4), 'visual', 'keeps measuring an alternative occasionally')
  assert.ok(wilson(6, 6).low < 1 && wilson(0, 0).high === 1)
})

test('coach personality changes behaviour, not facts', () => {
  const supportive = coachPolicy(defaultPrefs.coach)
  const challenging = coachPolicy({ ...defaultPrefs.coach, personality: 'challenging' })
  assert.ok(supportive.offerHintAfter < challenging.offerHintAfter)
  assert.ok(supportive.challenge < challenging.challenge)
  assert.equal(coachPolicy({ ...defaultPrefs.coach, assistance: 'minimal' }).offerHintAfter, Infinity)
  assert.equal(say('direct', 'correct', 3), say('direct', 'correct', 3))
})

test('preferences decode safely and never lose valid choices', () => {
  const saved = decodePrefs({ ...defaultPrefs, coach: { ...defaultPrefs.coach, name: 'Hoot', personality: 'nonsense' }, look: { pieces: 'merida', theme: 42 } })
  assert.equal(saved.coach.name, 'Hoot', 'a custom coach name survives a bad sibling field')
  assert.equal(saved.coach.personality, 'supportive')
  assert.equal(saved.look.pieces, 'merida')
  assert.equal(saved.look.theme, 'obsidian')
  const plain = (value: unknown) => JSON.parse(JSON.stringify(value))
  assert.deepEqual(plain(decodePrefs(null)), plain(defaultPrefs))
  assert.deepEqual(plain(decodePrefs(plain(defaultPrefs))), plain(defaultPrefs))
})
