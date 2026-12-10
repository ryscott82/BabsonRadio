import test from 'node:test'
import assert from 'node:assert/strict'
import { contrast, luminance, suggest, type SuggestInput } from './posterSuggest.ts'

const base: SuggestInput = { look: 'sound', colorway: 'dark', format: 'post', layout: 'stack', hasPhoto: false, tint: 'green', inkColor: null, accentColor: null, title: 'Open Mic', body: '', blockType: 'info', infoLabels: ['When', 'Time'], cornersFilled: false, hasEvent: true }
const ids = (i: Partial<SuggestInput>) => suggest({ ...base, ...i }).map(s => s.id)

test('contrast ratio matches the WCAG reference values', () => {
  assert.equal(contrast(luminance('#ffffff'), luminance('#000000')).toFixed(1), '21.0')
  assert.equal(contrast(luminance('#777777'), luminance('#ffffff')).toFixed(1), '4.5')
})
test('a clean poster has nothing to suggest', () => assert.deepEqual(ids({}), []))
test('light text on a bright photo suggests black text', () => {
  const s = suggest({ ...base, hasPhoto: true, bgLum: { title: 0.8 } })[0]
  assert.equal(s.id, 'contrast-title'); assert.equal(s.apply?.inkColor, '#121211')
})
test('good contrast stays quiet', () => assert.deepEqual(ids({ hasPhoto: true, bgLum: { title: 0.02, subtitle: 0.02 } }), []))
test('mid grey with no good answer gives advice but no one-click fix', () => {
  const s = suggest({ ...base, hasPhoto: true, bgLum: { subtitle: 0.18 } }).find(x => x.id === 'contrast-subtitle')
  assert.ok(s); assert.equal(s!.apply, undefined)
})
test('mostly red colors suggest a red photo tint', () => {
  assert.ok(ids({ hasPhoto: true, accentColor: '#e8462b' }).includes('red-tint'))
  assert.ok(!ids({ hasPhoto: true, accentColor: '#e8462b', inkColor: '#f7f4ed' }).includes('red-tint'))
  assert.ok(!ids({ hasPhoto: true, tint: 'onair', accentColor: '#e8462b' }).includes('red-tint'))
})
test('a red tint with no accent suggests a red accent', () => assert.ok(ids({ hasPhoto: true, tint: 'onair' }).includes('red-accent')))
test('every poster needs an event', () => assert.ok(ids({ hasEvent: false }).includes('event')))
test('long titles, long text and missing when boxes are flagged', () => {
  assert.ok(ids({ title: 'One two three four five' }).includes('title-long'))
  assert.ok(ids({ body: 'x'.repeat(130) }).includes('body-long'))
  assert.ok(ids({ infoLabels: ['Where'] }).includes('no-when'))
})
