import test from 'node:test'
import assert from 'node:assert/strict'
import { cleanPosterInput, visibleStationPosters, type StationPoster } from './stationPosters.ts'

const p = (id: string, o: Partial<StationPoster> = {}): StationPoster => ({ id, title: id, imageUrl: 'https://x/' + id, ar: 1.25, createdAt: 1000, expiresAt: 0, active: true, ...o })

test('shows active, unexpired posters, newest first', () => {
  const r = visibleStationPosters([p('a', { createdAt: 1 }), p('b', { createdAt: 3 }), p('c', { active: false }), p('d', { expiresAt: 5 }), p('e', { createdAt: 2, expiresAt: 100 })], 50)
  assert.deepEqual(r.map(x => x.id), ['b', 'e', 'a'])
})
test('caps the list at six', () => {
  assert.equal(visibleStationPosters(Array.from({ length: 9 }, (_, i) => p('p' + i))).length, 6)
})
test('input checks', () => {
  assert.ok('error' in cleanPosterInput({ title: ' ', ar: 1.25 }))
  assert.ok('error' in cleanPosterInput({ title: 'x', ar: 9 }))
  assert.ok('error' in cleanPosterInput({ title: 'x', ar: 1.25, expiresAt: 5 }, 10))
  assert.deepEqual(cleanPosterInput({ title: ' Hi ', ar: 1.25 }), { title: 'Hi', ar: 1.25, expiresAt: 0 })
})
