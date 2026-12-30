import { test } from 'node:test'
import assert from 'node:assert/strict'
import { checkWall, parseColor } from './wallCheck.ts'

test('white walls become a deep tint of the main light', () => {
  const out = parseColor(checkWall('#fbfbf8', ['hsl(210 80% 55%)']))!
  assert.ok(out.l < 0.3, 'dark')
  assert.ok(Math.abs(out.h - 210) < 4, 'light hue')
})
test('white wall with grey lights is charcoal', () => assert.equal(checkWall('#ffffff', []), '#2a2a2e'))
test('pale walls get darker but keep their hue', () => {
  const out = parseColor(checkWall('#f0c8a0', ['hsl(30 80% 55%)']))!
  assert.ok(Math.abs(out.l - 0.4) < 0.02)
  assert.ok(Math.abs(out.h - 30) < 4)
})
test('loud wall against an opposite light is muted', () => {
  const out = parseColor(checkWall('#e02020', ['hsl(150 90% 50%)']))!
  assert.ok(out.s <= 0.31 && out.l <= 0.31)
})
test('normal walls pass unchanged', () => {
  assert.equal(checkWall('#1a2b3c', ['hsl(200 80% 55%)']), '#1a2b3c')
  assert.equal(checkWall('#8a2020', ['hsl(10 80% 55%)']), '#8a2020')
})
test('unreadable colors pass through', () => assert.equal(checkWall('var(--x)', []), 'var(--x)'))
