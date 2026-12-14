import { test } from 'node:test'
import assert from 'node:assert/strict'
import { lightsFor } from './showLights.ts'

test('music shows get album-color lights, talk shows normal lights, the rest follow the station', () => {
  assert.equal(lightsFor('Music', false), true)
  for (const c of ['talk', 'Interview', 'news', 'podcast']) assert.equal(lightsFor(c, true), false)
  assert.equal(lightsFor('other', true), true); assert.equal(lightsFor('', false), false); assert.equal(lightsFor(undefined, true), true)
})
