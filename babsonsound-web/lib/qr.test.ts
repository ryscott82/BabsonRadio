import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { qrMatrix, qrSvg } from './qr.ts'

const hash = (t: string) => createHash('md5').update(qrMatrix(t).map(r => r.map(b => (b ? 1 : 0)).join('')).join('|')).digest('hex')

test('the QR codes are exactly the ones a real QR reader decoded when this was written', () => {
  // Both were rendered and read back by OpenCV's QR decoder (hello → "hello", the link → the same link). If the generator changes, these change.
  assert.equal(hash('hello'), '36a3953e6cb0eab0841c1376f724c298')
  assert.equal(hash('https://babsonradio.com/d/k7x2m9?s=b'), 'f4e645fc9c29ad95125de57d8f2f598e')
})

test('size grows with the text, the finder squares are in three corners, timing runs between them', () => {
  assert.equal(qrMatrix('hello').length, 21)
  assert.equal(qrMatrix('https://babsonradio.com/d/k7x2m9?s=b').length, 29)
  const m = qrMatrix('hello'), n = m.length
  for (const [x, y] of [[0, 0], [n - 7, 0], [0, n - 7]]) {
    for (let i = 0; i < 7; i++) { assert.equal(m[y][x + i], true); assert.equal(m[y + 6][x + i], true); assert.equal(m[y + i][x], true); assert.equal(m[y + i][x + 6], true) }
    assert.equal(m[y + 3][x + 3], true); assert.equal(m[y + 1][x + 1], false)
  }
  for (let i = 8; i < n - 8; i++) assert.equal(m[6][i], i % 2 === 0)
})

test('any of the eight masks can be forced and the result changes', () => {
  const seen = new Set(Array.from({ length: 8 }, (_, k) => qrMatrix('hello', k).map(r => r.join('')).join('|')))
  assert.equal(seen.size, 8)
})

test('text that is too long is refused, accented letters take more than one byte', () => {
  assert.throws(() => qrMatrix('x'.repeat(200)), /too long/)
  assert.doesNotThrow(() => qrMatrix('x'.repeat(150)))
  assert.ok(qrMatrix('é'.repeat(80)).length > qrMatrix('e'.repeat(80)).length)
})

test('the SVG path covers the code with a quiet zone', () => {
  const { size, d } = qrSvg('hello')
  assert.equal(size, 21 + 8)
  assert.match(d, /^M4 4h1v1h-1z/) // the corner of the first finder square
})
