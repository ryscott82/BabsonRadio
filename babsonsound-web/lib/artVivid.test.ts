import test from 'node:test'
import assert from 'node:assert/strict'
import { vividFromPixels } from './artColor.ts'

const N = 16
function img(f: (x: number, y: number) => [number, number, number]) {
  const a: number[] = []
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) a.push(...f(x, y), 255)
  return a
}
const hueOf = (hex: string) => {
  const n = parseInt(hex.slice(1), 16), r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255
  const mx = Math.max(r, g, b), d = mx - Math.min(r, g, b)
  return Math.round((mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60)
}

test('takes real cover colors, not an average', () => {
  const c = vividFromPixels(img((x) => (x < 8 ? [20, 60, 200] : [220, 30, 40])), N)
  const hues = c.map(hueOf)
  assert.ok(hues.some(h => h > 210 && h < 235), 'blue stays blue')
  assert.ok(hues.some(h => h < 5 || h > 355), 'red stays red')
})
test('a pale icy cover keeps its own tint instead of a stock color', () => {
  const c = vividFromPixels(img(() => [225, 238, 248]), N)
  assert.equal(c.length, 1)
  assert.ok(hueOf(c[0]) > 195 && hueOf(c[0]) < 215)
})
test('pure grey gives nothing', () => {
  assert.deepEqual(vividFromPixels(img(() => [128, 128, 128]), N), [])
})

test('blond hair and skin in the middle do not outvote a red sweater below', () => {
  // 16x16: hair (gold) fills the middle, a red sweater sits in the bottom rows
  const c = vividFromPixels(img((x, y) => (y >= 13 ? [200, 25, 35] : x > 2 && x < 13 && y > 1 ? [225, 170, 80] : [30, 30, 40])), N)
  assert.ok(c.length >= 1)
  const h = hueOf(c[0])
  assert.ok(h < 8 || h > 350, 'main color is the red, got hue ' + h)
})
