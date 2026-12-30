import test from 'node:test'
import assert from 'node:assert/strict'
import { dueBetween, flipDigits, stepOf } from './episodeReactions.ts'

test('stepOf puts seconds into 5-second steps', () => {
  assert.equal(stepOf(0), 0); assert.equal(stepOf(4.9), 0); assert.equal(stepOf(5), 1); assert.equal(stepOf(-3), 0)
})

test('dueBetween rains the steps crossed, capped, and nothing on a seek', () => {
  const marks = { '2': { '🔥': 5, '❤️': 1 }, '3': { '👏': 1 } }
  assert.deepEqual(dueBetween(marks, 9, 10.2), ['🔥', '🔥', '🔥'])
  assert.deepEqual(dueBetween(marks, 10.2, 15.1), ['👏'])
  assert.deepEqual(dueBetween(marks, 0, 100), [])
  assert.deepEqual(dueBetween(marks, 12, 11), [])
})

test('flipDigits pads', () => {
  assert.deepEqual(flipDigits(42), ['0', '0', '4', '2'])
  assert.deepEqual(flipDigits(123456), ['1', '2', '3', '4', '5', '6'])
})
