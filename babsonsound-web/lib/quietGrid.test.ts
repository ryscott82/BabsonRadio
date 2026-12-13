import { test } from 'node:test'
import assert from 'node:assert/strict'
import { emptyGrid, gridToQuiet, quietToGrid } from './quietGrid.ts'
import { parseQuiet, quietAt } from './studioBookCore.ts'

test('the recommended hours round-trip through the grid', () => {
  const spec = 'Mon-Fri 10-16:30; Mon-Fri 23-7; Sat-Sun 2-8'
  const g = quietToGrid(spec)!
  assert.equal(g[1][20], true); assert.equal(g[1][32], true); assert.equal(g[1][33], false) // Monday 10:00 and 16:00 on, 16:30 off
  assert.equal(g[1][0], true); assert.equal(g[1][47], true) // overnight
  const back = gridToQuiet(g)
  assert.ok(parseQuiet(back), back)
  assert.deepEqual(quietToGrid(back), g)
})
test('the text it writes means the same hours as the grid', () => {
  const g = emptyGrid(); for (let s = 18; s < 24; s++) g[3][s] = true // Wednesday 9 to 12
  assert.equal(gridToQuiet(g), 'Wed 9-12')
  const sun = Date.UTC(2026, 11, 16, 10, 0) // a Wednesday, 10:00 UTC
  assert.equal(quietAt('Wed 9-12', sun), quietAt(gridToQuiet(g), sun))
})
test('an empty grid is no quiet hours; bad text gives null', () => {
  assert.equal(gridToQuiet(emptyGrid()), '')
  assert.equal(quietToGrid('Monday morning'), null)
})
test('overnight hours and shared blocks read like a person would write them', () => {
  assert.equal(gridToQuiet(quietToGrid('Mon-Fri 10-16:30; Mon-Fri 23-7; Sat-Sun 2-8')!), 'Mon-Fri 10-16:30; Mon-Fri 23-7; Sat-Sun 2-8')
  const g = quietToGrid('Mon-Fri 9-16')!; g[3][37] = true // Wednesday 18:30 too
  assert.equal(gridToQuiet(g), 'Mon-Fri 9-16; Wed 18:30-19')
})
