import assert from 'node:assert/strict'
import test from 'node:test'
import { decodePrefs } from '../src/core/prefs.ts'

test('0.1.0 preferences keep every choice', () => {
  const old = decodePrefs({ look: { theme: 'walnut', wallpaper: 'constellation', background: '#1a0f12', board: 'walnut' }, coach: { name: 'Ada', eyes: 'jade', plumage: 'snow' } })
  assert.equal(old.look.theme, 'walnut'); assert.equal(old.look.wallpaper, 'constellation'); assert.equal(old.look.background, '#1a0f12')
  assert.equal(old.coach.name, 'Ada'); assert.equal(old.coach.plumage, 'snow')
  assert.equal('eyes' in old.coach, false) // the retired eye colour is dropped, nothing else changes
})

test('0.1.1 saves with an eye colour still load; new backdrops are kept; unknown ones fall back', () => {
  const saved = decodePrefs({ look: { wallpaper: 'scoresheet' }, coach: { name: 'Ada', eyes: 'violet', accessory: 'scarf' } })
  assert.equal(saved.look.wallpaper, 'scoresheet'); assert.equal(saved.coach.accessory, 'scarf'); assert.equal(saved.coach.name, 'Ada')
  assert.equal(decodePrefs({ look: { wallpaper: 'disco' } }).look.wallpaper, decodePrefs({}).look.wallpaper)
})

test('owl plumage: original names and custom colours are kept, anything else falls back', () => {
  assert.equal(decodePrefs({ coach: { plumage: 'moss' } }).coach.plumage, 'moss')
  assert.equal(decodePrefs({ coach: { plumage: '#3E5194' } }).coach.plumage, '#3e5194')
  assert.equal(decodePrefs({ coach: { plumage: 'url(javascript:x)' } }).coach.plumage, 'gold')
  assert.equal(decodePrefs({ coach: { plumage: '#12345' } }).coach.plumage, 'gold')
})
