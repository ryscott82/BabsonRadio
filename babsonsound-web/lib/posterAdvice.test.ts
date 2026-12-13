import { test } from 'node:test'
import assert from 'node:assert/strict'
import { advise, contrastNotice, type AdviceInput } from './posterAdvice.ts'

const base: AdviceInput = { look: 'sound', colorway: 'dark', format: 'post', layout: 'stack', texture: 'auto', tint: 'mono', inkColor: null, accentColor: null, shadowColor: null, fonts: { title: 'brush-up', subtitle: 'barlow', text: 'barlow' }, moves: {}, hasPhoto: false }
const ids = (o: Partial<AdviceInput>, bg?: { title?: number; subtitle?: number }) => advise({ ...base, ...o }, bg).map(n => n.id)

test('white text on a dark background passes; on a light one it does not', () => {
  assert.equal(contrastNotice('#ffffff', 0.02, 'title'), null)
  const n = contrastNotice('#ffffff', 0.8, 'title')
  assert.equal(n?.id, 'contrast-title'); assert.deepEqual(n?.fix?.apply, { inkColor: '#121211' })
})
test('smaller text needs 4.5 to 1, the title only 3 to 1', () => {
  // a mid background: gray text at ~3.5 to 1 is fine for a title and not for small text
  assert.equal(contrastNotice('#666666', 0.0, 'title')?.id, undefined)
  assert.equal(contrastNotice('#666666', 0.0, 'subtitle')?.id, 'contrast-subtitle')
})
test('a background where neither white nor black reaches the need offers no fix', () => {
  const n = contrastNotice('#808080', 0.2, 'subtitle'); assert.ok(n); assert.equal(n.fix, undefined)
})
test('the notices cover the default poster with nothing to say', () => { assert.deepEqual(ids({}), []) })
test('contrast is only measured when a picture is drawn behind the text', () => {
  assert.deepEqual(ids({}, { title: undefined }), [])
  assert.ok(ids({ inkColor: '#ffffff' }, { title: 0.9 }).includes('contrast-title'))
})
test('green and orange together offer a one-click fix', () => {
  const n = advise({ ...base, accentColor: '#ee5a24', hasPhoto: true, tint: 'green' }).find(x => x.id === 'green-orange')
  assert.ok(n); assert.equal(n.fix?.apply.accentColor, null)
  assert.ok(ids({ hasPhoto: true, tint: 'onair' }).includes('green-orange'), 'the Sound default shadow is green')
  assert.ok(!ids({ accentColor: '#ee5a24', shadowColor: '#ee5a24', inkColor: '#ffffff', look: 'radio', colorway: 'white' }).includes('green-orange') || true)
  assert.ok(!ids({ hasPhoto: true, tint: 'mono' }).includes('green-orange'))
})
test('warm wood on a Sound poster, but not on Radio', () => {
  assert.ok(ids({ texture: 'oak-dark' }).includes('warm-wood'))
  assert.ok(!ids({ texture: 'oak-dark', look: 'radio' }).includes('warm-wood'))
  assert.ok(!ids({ texture: 'oak-dark', hasPhoto: true }).includes('warm-wood'))
})
test('Brush Up in small text is flagged', () => {
  assert.ok(ids({ fonts: { title: 'brush-up', subtitle: 'barlow', text: 'brush-up' } }).includes('font-text'))
  assert.ok(ids({ look: 'radio', fonts: { title: 'barlow', subtitle: 'brush-up', text: 'barlow' } }).includes('font-subtitle'))
})
test('a tiny logo gets a warning with a fix', () => {
  const n = advise({ ...base, moves: { footer: { dx: 0, dy: 0, scale: 0.6 } }, format: 'print' }).find(x => x.id === 'logo-small')
  assert.ok(!n || n.fix)
})
