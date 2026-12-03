import assert from 'node:assert/strict'
import test from 'node:test'
import { contrast } from '../src/core/color.ts'

test('contrast matches WCAG reference values', () => {
  assert.equal(Math.round(contrast('#000000', '#ffffff')), 21)
  assert.equal(contrast('#777777', '#777777'), 1)
  assert.ok(Math.abs(contrast('#767676', '#ffffff') - 4.54) < 0.01)
})
