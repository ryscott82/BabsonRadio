import test from 'node:test'
import assert from 'node:assert/strict'
import { shuffleSpec, BRAND_COLORS } from './posterShuffle.ts'
import type { PosterSpec } from './posterMaker.ts'

const base = { corners: { date: '', time: '', bottomLeft: '', bottomRight: '' } } as unknown as PosterSpec
const seeded = (seed: number) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296 }

test('shuffle stays inside the brand rules over many draws', () => {
  for (let i = 0; i < 300; i++) {
    const { patch, background } = shuffleSpec(base, { backdrops: ['a', 'b'], stock: [], rng: seeded(i + 1) })
    assert.ok(['sound', 'radio', 'studio'].includes(patch.look!))
    assert.ok(patch.layout !== 'corners', 'corners needs corner text')
    assert.notEqual(background.kind, 'stock')
    if (patch.look === 'sound') assert.equal(patch.beaver, false)
    if (patch.colorway === 'mono') assert.equal(patch.accentColor, null)
    for (const m of Object.values(patch.moves!)) { assert.ok(m.scale <= 1 && m.scale >= 0.88); assert.ok(Math.abs(m.dx) <= 0.03 && Math.abs(m.dy) <= 0.02) }
    assert.ok(patch.strength! >= 0.7 && patch.strength! <= 1)
  }
})
test('corners only with a photo and corner text; stock only when there is some', () => {
  const sp = { corners: { date: 'Dec 11', time: '', bottomLeft: '', bottomRight: '' } } as unknown as PosterSpec
  let sawCorners = false, sawStock = false
  for (let i = 0; i < 400; i++) {
    const { patch, background } = shuffleSpec(sp, { backdrops: ['a'], stock: ['s1'], rng: seeded(i + 7) })
    if (patch.layout === 'corners') { sawCorners = true; assert.notEqual(background.kind, 'none') }
    if (background.kind === 'stock') { sawStock = true; assert.equal(background.id, 's1') }
  }
  assert.ok(sawCorners && sawStock)
})
test('On Air red is one of the brand colors', () => { assert.ok(BRAND_COLORS.some(c => c.hex === '#e8462b')) })
