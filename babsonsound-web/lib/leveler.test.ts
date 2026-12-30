import test from 'node:test'
import assert from 'node:assert/strict'
import { GATE_DB, MAX_GAIN_DB, TARGET_DB, fromDb, gainFor, nextLoudness, rmsOf } from './leveler.ts'

test('a quiet song is raised, a loud one lowered, within the limit', () => {
  const quiet = fromDb(TARGET_DB - 6) ** 2, loud = fromDb(TARGET_DB + 4) ** 2
  assert.ok(Math.abs(gainFor(quiet) - 6) < 1e-9)
  assert.ok(Math.abs(gainFor(loud) + 4) < 1e-9)
  assert.equal(gainFor(fromDb(TARGET_DB - 30) ** 2), MAX_GAIN_DB)
  assert.equal(gainFor(null), 0)
})

test('pauses hold the reading, sound moves it slowly', () => {
  const silent = fromDb(GATE_DB - 10)
  assert.equal(nextLoudness(0.01, silent, 0.1), 0.01)
  assert.equal(nextLoudness(null, silent, 0.1), null)
  const n = nextLoudness(0.0001, 0.1, 0.1)!
  assert.ok(n > 0.0001 && n < 0.01)
})

test('rmsOf', () => { assert.ok(Math.abs(rmsOf(new Float32Array([1, -1, 1, -1])) - 1) < 1e-9) })
