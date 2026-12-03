import assert from 'node:assert/strict'
import test from 'node:test'
import { contrast } from '../src/core/color.ts'

test('contrast matches WCAG reference values', () => {
  assert.equal(Math.round(contrast('#000000', '#ffffff')), 21)
  assert.equal(contrast('#777777', '#777777'), 1)
  assert.ok(Math.abs(contrast('#767676', '#ffffff') - 4.54) < 0.01)
})

import { fromHsl, owlPalette, toHsl } from '../src/core/color.ts'

test('hsl round trip', () => {
  for (const hex of ['#c9973f', '#3e5194', '#000000', '#ffffff', '#2f7f7a']) assert.equal(fromHsl(...toHsl(hex)), hex)
})

test('any owl colour keeps a readable face and closed eyes', () => {
  for (const main of ['#000000', '#ffffff', '#ff0000', '#00ff00', '#0000ff', '#ffff00', '#7b5232', '#808080']) {
    const [body, belly, disc, line] = owlPalette(main)
    assert.ok(contrast(line, disc) >= 7, main + ' eyes on face ' + contrast(line, disc).toFixed(1))
    assert.ok(toHsl(belly)[2] > toHsl(body)[2] + 0.1 && toHsl(disc)[2] > toHsl(body)[2] + 0.1, main + ' face lighter than body')
  }
})
