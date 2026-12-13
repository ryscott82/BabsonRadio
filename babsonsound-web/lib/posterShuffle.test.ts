import test from 'node:test'
import assert from 'node:assert/strict'
import { shuffleSpec, BRAND_COLORS } from './posterShuffle.ts'
import type { PosterSpec } from './posterMaker.ts'

const base = { corners: { date: '', time: '', bottomLeft: '', bottomRight: '' } } as unknown as PosterSpec
const seeded = (seed: number) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296 }

test('shuffle stays inside the brand rules over many draws', () => {
  for (let i = 0; i < 300; i++) {
    const { patch, background } = shuffleSpec(base, { stock: [], rng: seeded(i + 1) })
    assert.ok(['sound', 'radio', 'studio'].includes(patch.look!))
    assert.ok(patch.layout !== 'corners', 'corners needs corner text')
    assert.equal(background.kind, 'none')
    if (patch.look === 'sound') assert.equal(patch.beaver, false)
    assert.ok(patch.accentColor, 'the accent is always one of mono, green or orange')
    for (const m of Object.values(patch.moves!)) { assert.ok(m.scale <= 1 && m.scale >= 0.88); assert.ok(Math.abs(m.dx) <= 0.03 && Math.abs(m.dy) <= 0.02) }
    assert.ok(patch.strength! >= 0.7 && patch.strength! <= 1)
  }
})
test('corners only with a photo and corner text; stock only when there is some', () => {
  const sp = { corners: { date: 'Dec 11', time: '', bottomLeft: '', bottomRight: '' } } as unknown as PosterSpec
  let sawCorners = false, sawStock = false
  for (let i = 0; i < 400; i++) {
    const { patch, background } = shuffleSpec(sp, { stock: ['s1'], rng: seeded(i + 7) })
    if (patch.layout === 'corners') { sawCorners = true; assert.notEqual(background.kind, 'none') }
    if (background.kind === 'stock') { sawStock = true; assert.equal(background.id, 's1') }
  }
  assert.ok(sawCorners && sawStock)
})
test('On Air red is one of the brand colors', () => { assert.ok(BRAND_COLORS.some(c => c.hex === '#ee5a24')) })

test('shuffle never mixes green and orange, and picks a tint that matches the accent', async () => {
  const { accentOf } = await import('./posterAccent.ts')
  const sp = { corners: { date: '', time: '', bottomLeft: '', bottomRight: '' } } as unknown as Parameters<typeof shuffleSpec>[0]
  let seed = 7; const rng = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
  for (let n = 0; n < 200; n++) {
    const p = shuffleSpec(sp, { stock: [], rng }).patch
    const id = accentOf(p.accentColor ?? '')
    assert.ok(id, 'accent is mono, green or orange')
    assert.equal(p.tint, id === 'orange' ? 'onair' : id === 'green' ? 'green' : 'mono')
    assert.equal(p.cardTint, p.tint)
    if (p.look === 'sound') assert.ok(!String(p.texture).startsWith('oak'), 'no warm wood on Sound')
  }
})
