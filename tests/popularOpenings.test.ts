import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { popularOpenings } from '../src/content/popularOpenings.ts'

test('every popular opening is a real catalogue entry: same name, ECO code and moves', () => {
  const catalogue: { eco: string; name: string; pgn: string }[] = JSON.parse(readFileSync('public/data/openings.json', 'utf8'))
  for (const opening of popularOpenings.flatMap((group) => group.openings)) {
    assert.ok(catalogue.some((entry) => entry.name === opening.name && entry.eco === opening.eco && entry.pgn === opening.pgn), opening.name)
  }
})
