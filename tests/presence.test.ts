import assert from 'node:assert/strict'
import test from 'node:test'
// @ts-expect-error plain JS worker module
import { prune, TTL } from '../presence/worker.js'

test('presence counts each id once and expires quiet ones', () => {
  const seen = new Map([['a', 0], ['b', TTL / 2]])
  seen.set('b', TTL / 2 + 1000) // a second tab with the same id only refreshes it
  assert.equal(prune(seen, TTL), 2)
  assert.equal(prune(seen, TTL + 1), 1)
  assert.equal(seen.has('a'), false)
})

test('a browser checking in every 15 seconds never drops out, even with one late check-in', () => {
  assert.ok(TTL >= 2 * 15_000 + 10_000)
})
