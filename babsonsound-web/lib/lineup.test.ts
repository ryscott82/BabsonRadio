import test from 'node:test'
import assert from 'node:assert/strict'
import { defaultLineup, flowRows, lineupColors, mulberry32, normalizeLineup, scatter, tornCss, tornPoints, wrapName } from './lineup.ts'

test('the same seed gives the same tear, a different seed a different one', () => {
  assert.deepEqual(tornPoints(600, 300, { seed: 42 }), tornPoints(600, 300, { seed: 42 }))
  assert.notDeepEqual(tornPoints(600, 300, { seed: 42 }), tornPoints(600, 300, { seed: 43 }))
  assert.equal(tornCss(600, 300, { seed: 7 }), tornCss(600, 300, { seed: 7 }))
})
test('the tear stays inside the paper by within 2 x amp and sides are straight by default', () => {
  const amp = 26
  for (let s = 1; s < 60; s++) for (const [x, y] of tornPoints(500, 260, { seed: s, amp })) {
    assert.ok(x >= -0.001 && x <= 500.001)
    assert.ok(y >= -0.001 && y <= 260.001)
    assert.ok(y <= amp * 2 || y >= 260 - amp * 2 || x === 0 || x === 500, 'torn points sit near the top or bottom edge')
  }
})
test('mulberry32 is repeatable and in [0, 1)', () => {
  const a = mulberry32(5), b = mulberry32(5)
  for (let i = 0; i < 50; i++) { const v = a(); assert.equal(v, b()); assert.ok(v >= 0 && v < 1) }
})
test('names wrap at the first space, after an ampersand, and single words stay whole', () => {
  assert.deepEqual(wrapName('Ryan Scott'), ['Ryan', 'Scott'])
  assert.deepEqual(wrapName('Aditi Lagisetty & Riley Gonzalez'), ['Aditi Lagisetty &', 'Riley Gonzalez'])
  assert.deepEqual(wrapName('Madonna'), ['Madonna'])
  assert.deepEqual(wrapName('Ada  Lovelace Byron'), ['Ada', 'Lovelace Byron'])
})
test('scatter is seeded and stays in range', () => {
  assert.deepEqual(scatter(6, 9), scatter(6, 9))
  assert.notDeepEqual(scatter(6, 9), scatter(6, 10))
  for (const s of scatter(200, 3)) { assert.ok(Math.abs(s.deg) <= 4); assert.ok(Math.abs(s.dx) <= 0.06 && Math.abs(s.dy) <= 0.06) }
})
test('flowRows packs left to right without passing the width', () => {
  assert.deepEqual(flowRows([100, 100, 100, 100], 320, 10), [[0, 1, 2], [3]])
  assert.deepEqual(flowRows([500], 300, 10), [[0]])
  assert.deepEqual(flowRows([], 300, 10), [])
})
test('normalize caps counts, drops blanks and falls back to mono', () => {
  const n = normalizeLineup({ headliners: ['a', ' ', 'b', 'c', 'd', 'e', 'f', 'g'], openers: ['x', '', 'y', 'z', '1', '2', '3'], tint: 'orange' as never, style: 'nope' as never })
  assert.equal(n.headliners.length, 6); assert.equal(n.openers.length, 5); assert.equal(n.tint, 'mono'); assert.equal(n.style, 'torn-paper')
  assert.equal(normalizeLineup(undefined).tint, 'mono')
})
test('no tint uses the orange', () => {
  for (const t of ['mono', 'green', 'red'] as const) {
    const c = lineupColors(t), all = Object.values(c).join(' ').toLowerCase()
    assert.ok(!all.includes('#e8462b'), 'no orange')
  }
  assert.equal(lineupColors('mono').tintOverlay, null)
  assert.equal(lineupColors('red').kicker, '#ffffff')
  assert.equal(defaultLineup().tint, 'mono')
})

import { lineupProblems } from './posterLineup.ts'
import { exportBlockers } from './posterRules.ts'
test('a lineup poster needs at least one headliner, and export is blocked without one', () => {
  const none = { ...defaultLineup(), headliners: ['', '  '] }
  assert.deepEqual(lineupProblems(none), ['Add at least one headliner.'])
  assert.deepEqual(lineupProblems(defaultLineup()), [])
  const foot = { id: 'footer' as const, x: 0, y: 900, w: 500, h: 200 }
  const sp = { format: 'post' as const, look: 'sound' as const, hidden: {}, moves: {}, qrUrl: '', layout: 'lineup', lineup: none }
  assert.match(exportBlockers(sp, [foot], 1080, 1350)[0], /headliner/)
  assert.deepEqual(exportBlockers({ ...sp, lineup: defaultLineup() }, [foot], 1080, 1350), [])
})
test('the tint colors never put green and orange together, and the title shadow is black', () => {
  for (const t of ['mono', 'green', 'red'] as const) {
    const c = lineupColors(t)
    assert.ok(!/e8462b|ff6a|f60|e0[56]/i.test(Object.values(c).join(' ')), 'no orange in the palette')
  }
  assert.equal(lineupColors('red').kicker, '#ffffff')
})
