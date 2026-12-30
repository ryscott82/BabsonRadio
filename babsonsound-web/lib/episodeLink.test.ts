import test from 'node:test'
import assert from 'node:assert/strict'
import { epParamOf, episodePath, idFromParam, idFromSegments, shortOf } from './episodeLink.ts'

test('episodePath carries the names and ends with the short id', () => {
  assert.equal(episodePath({ id: 'AbCdEfGh123456789012', showName: 'House Jazz', title: 'Late Night Mix!' }), '/episode/house-jazz/late-night-mix/AbCdEfGh')
  assert.equal(episodePath({ id: 'AbCdEfGh1234', showName: 'Talk Time', title: 'Talk Time' }), '/episode/talk-time/AbCdEfGh')
  assert.equal(episodePath({ id: 'xyz' }), '/episode/xyz')
  assert.equal(episodePath({ id: 'AbCdEfGh99', showName: 'Café Olé' }), '/episode/cafe-ole/AbCdEfGh')
})

test('the last segment is the id; names can change freely', () => {
  assert.equal(idFromSegments(['house-jazz', 'late-night-mix', 'AbCdEfGh']), 'AbCdEfGh')
  assert.equal(idFromSegments(['AbCdEfGh123456789012']), 'AbCdEfGh123456789012')
  assert.equal(shortOf('AbCdEfGh123456789012'), 'AbCdEfGh')
})

test('the ?ep= value round trips', () => {
  const v = epParamOf({ id: 'AbCdEfGh123456789012', showName: 'House Jazz' })
  assert.equal(v, 'AbCdEfGh~house-jazz')
  assert.equal(idFromParam(v), 'AbCdEfGh')
  assert.equal(idFromParam(null), '')
})
