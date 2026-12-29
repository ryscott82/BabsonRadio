import test from 'node:test'
import assert from 'node:assert/strict'
import { hoursOf, secondsGained } from './listenTotals.ts'

test('secondsGained adds only what is new and never goes negative', () => {
  assert.equal(secondsGained(0, 600), 600)
  assert.equal(secondsGained(600, 1200), 600)
  assert.equal(secondsGained(1200, 1200), 0)
  assert.equal(secondsGained(1200, 900), 0)
  assert.equal(secondsGained(NaN, 30), 30)
})

test('hoursOf rounds to one decimal', () => {
  assert.equal(hoursOf(3600), 1)
  assert.equal(hoursOf(5400), 1.5)
  assert.equal(hoursOf(0), 0)
})
