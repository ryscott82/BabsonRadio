import { test } from 'node:test'
import assert from 'node:assert/strict'
import { roomLayout, homeSpots, sideRecords, sleeveSpots, catColor } from '../components/room/geometry.ts'

// The lighting maps in public/room/lm were baked from this layout: if these numbers move, the light and shadows no longer line up.
test('listening room: page heights match the baked lighting maps', () => {
  assert.equal(roomLayout('home').H, 1940)
  assert.equal(roomLayout('about').H, 802) // one screen
  assert.equal(roomLayout('schedule').H, 1638)
  assert.equal(roomLayout('events').H, 1728)
  assert.equal(roomLayout('library').H, 2592)
  assert.deepEqual(roomLayout('home').uprights.map(u => u.x), [0, 234, 1342, 1576])
  assert.equal(roomLayout('home').mapKey, '1600')
  assert.equal(roomLayout('about').mapKey, 'about')
})

test('listening room: the receiver sits on the top shelf and the turntable on the receiver', () => {
  const L = roomLayout('home'), P = homeSpots(L)
  assert.ok(Math.abs(P.rcv.y + 118 - L.baseY(L.fy(0), 250)) < 0.001)
  assert.equal(P.tt.x, P.rcv.x + 70)
  assert.equal(P.lid.y, P.rcv.y - 12) // the lid is on the receiver
  assert.equal(P.tt.y + P.tt.h, P.lid.y) // and the record player stands right on the lid, no gap
  assert.ok(P.rcv.x < P.sleeve.x + P.sleeve.s && P.rcv.x + 580 > P.poster.x) // between the sleeve and the poster, overlapping each a little
})

test('listening room: side records are the same on every visit, and only name real shows', () => {
  const L = roomLayout('home')
  const a = sideRecords(L, ['Babson College']), b = sideRecords(L, ['Babson College'])
  assert.deepEqual(a, b)
  assert.equal(a.length, 5)
  assert.ok(a.flat().every(r => r.text === '' || r.text === 'Babson College'))
  assert.ok(sideRecords(L, []).flat().every(r => r.show === -1 && r.text === ''))
  assert.equal(sideRecords(roomLayout('library'), []).length, 7)
  assert.equal(sideRecords(roomLayout('events'), []).length, 3)
})

test('listening room: three sleeves to a shelf, and category colors', () => {
  const s = sleeveSpots(roomLayout('library'), 15, 1)
  assert.deepEqual([...new Set(s.map(x => x.row))], [1, 2, 3, 4, 5])
  assert.equal(catColor('music'), '#1d7850')
  assert.equal(catColor('Other'), '#46463f')
})
