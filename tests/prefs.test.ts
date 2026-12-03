import assert from 'node:assert/strict'
import test from 'node:test'
import { decodePrefs } from '../src/core/prefs.ts'

test('0.1.0 preferences keep every choice after the 0.1.1 update', () => {
  const old = decodePrefs({ look: { theme: 'walnut', wallpaper: 'constellation', background: '#1a0f12', board: 'walnut' }, coach: { name: 'Ada', eyes: 'jade', plumage: 'snow' } })
  assert.equal(old.look.theme, 'walnut'); assert.equal(old.look.wallpaper, 'constellation'); assert.equal(old.look.background, '#1a0f12')
  assert.equal(old.coach.name, 'Ada'); assert.equal(old.coach.eyes, 'jade'); assert.equal(old.coach.plumage, 'snow')
})

test('new backdrops and eye colours are kept; unknown ones fall back', () => {
  assert.equal(decodePrefs({ look: { wallpaper: 'scoresheet' }, coach: { eyes: 'violet' } }).look.wallpaper, 'scoresheet')
  assert.equal(decodePrefs({ coach: { eyes: 'hazel' } }).coach.eyes, 'hazel')
  assert.equal(decodePrefs({ look: { wallpaper: 'disco' } }).look.wallpaper, decodePrefs({}).look.wallpaper)
})
