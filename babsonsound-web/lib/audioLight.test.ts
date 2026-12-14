import test from 'node:test'
import assert from 'node:assert/strict'
import { DEFAULT_AUDIO_LIGHT, beatGroups, cleanAudioLight } from './audioLight.ts'

test('nothing saved gives the site defaults', () => {
  assert.deepEqual(cleanAudioLight(null), DEFAULT_AUDIO_LIGHT)
  assert.deepEqual(cleanAudioLight({}), DEFAULT_AUDIO_LIGHT)
})
test('every number is kept inside its range, and a bad pattern falls back', () => {
  const c = cleanAudioLight({ boost: { bands: [99, -99, 0, 0, 0, 0, 0, 'x'], overdrive: 5 }, lights: { fadeSec: 0, minGapMs: 5000, pattern: 'strobe' } })
  assert.equal(c.boost.bands[0], 12); assert.equal(c.boost.bands[1], -12); assert.equal(c.boost.bands[7], DEFAULT_AUDIO_LIGHT.boost.bands[7])
  assert.equal(c.boost.overdrive, 1)
  assert.equal(c.lights.fadeSec, 0.03); assert.equal(c.lights.minGapMs, 1000); assert.equal(c.lights.pattern, 'chase')
})
test('a wrong number of EQ bands keeps the default curve', () => {
  assert.deepEqual(cleanAudioLight({ boost: { bands: [1, 2] } }).boost.bands, DEFAULT_AUDIO_LIGHT.boost.bands)
})
test('patterns: chase lights one group in turn, alternate two pairs, together all', () => {
  assert.deepEqual([0, 1, 2, 3, 4].map(n => beatGroups('chase', n)), [['bs'], ['bp'], ['b3'], ['b2'], ['bs']])
  assert.deepEqual(beatGroups('alternate', 1), ['bp', 'b2'])
  assert.equal(beatGroups('together', 7).length, 4)
})
