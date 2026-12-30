import test from 'node:test'
import assert from 'node:assert/strict'
import { dayKey, pickAlbums, shelfAlbums } from './albumPicks.ts'

const all = [
  { key: 'a|1', artist: 'Adele', album: '25', year: '2015', art: 'x' },
  { key: 'b|2', artist: 'Beyoncé', album: 'Lemonade', year: '2016', art: '' },
  { key: 'c|3', artist: 'Coldplay', album: 'Parachutes', year: '2000', art: 'y' },
]

test('liked artists come first, the rest in a daily shuffle that is stable', () => {
  const p = pickAlbums(all, new Map([['beyonce', 3]]), '2026-12-30')
  assert.equal(p[0].artist, 'Beyoncé'); assert.equal(p[0].why, 'liked')
  assert.deepEqual(pickAlbums(all, new Map(), '2026-12-30').map(a => a.key), pickAlbums(all, new Map(), '2026-12-30').map(a => a.key))
  assert.ok(p.slice(1).every(a => a.why === 'station'))
})

test('shelfAlbums only takes albums with a cover', () => {
  const s = shelfAlbums(pickAlbums(all, new Map(), 'd'), 5, 'd')
  assert.equal(s.length, 2); assert.ok(s.every(a => a.art))
})

test('dayKey', () => { assert.equal(dayKey(Date.UTC(2026, 11, 30, 3)), '2026-12-29') })
