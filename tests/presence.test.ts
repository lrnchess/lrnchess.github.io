import assert from 'node:assert/strict'
import test from 'node:test'
// @ts-expect-error plain JS worker module
import { prune, TTL } from '../presence/worker.js'

test('presence counts each id once and expires quiet ones', () => {
  const seen = new Map([['a', 0], ['b', 100_000]])
  seen.set('b', 120_000) // a second tab with the same id only refreshes it
  assert.equal(prune(seen, 100_000), 2)
  assert.equal(prune(seen, TTL + 1), 1)
  assert.equal(seen.has('a'), false)
})
