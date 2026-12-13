import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ACCENTS, accentHex, accentOf, accentPatch } from './posterAccent.ts'
import { defaultFonts, effectiveColors } from './posterMaker.ts'

test('each accent sets the colors and both photo tints together', () => {
  for (const a of ACCENTS) {
    const p = accentPatch(a.id, 'dark'); assert.equal(p.tint, a.tint); assert.equal(p.cardTint, a.tint); assert.equal(p.shadowColor, null)
    assert.equal(accentOf(p.accentColor as string), a.id)
  }
})
test('mono is light on dark posters and dark on light ones', () => {
  assert.notEqual(accentHex('mono', 'dark'), accentHex('mono', 'white'))
  assert.equal(accentOf(accentHex('mono', 'white')), 'mono')
})
test('the picker highlights the accent in use, even before one is picked', () => {
  assert.equal(accentOf(effectiveColors({ look: 'sound', colorway: 'dark', inkColor: null, accentColor: null, shadowColor: null }).accent), 'green')
})
test('Sound titles start in Brush Up and everything else in Barlow; no font forces lowercase', () => {
  assert.equal(defaultFonts('sound').title, 'brush-up'); assert.equal(defaultFonts('radio').title, 'barlow'); assert.equal(defaultFonts('sound').text, 'barlow')
})
