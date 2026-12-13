import test from 'node:test'
import assert from 'node:assert/strict'
import { eventBoxes, eventCorners, eventTime } from './posterEvent.ts'

const NY = 'America/New_York'
const at = (h: number, m = 0) => Date.UTC(2026, 11, 11, h + 5, m) // Dec 11 2026, New York time

test('event boxes: day, a time range, and the place', () => {
  const b = eventBoxes({ startAt: at(19), endAt: at(20, 30), place: 'Reynolds Campus Center' }, NY)
  assert.deepEqual(b, [{ label: 'When', value: 'Fri, Dec 11' }, { label: 'Time', value: '7 to 8:30 pm' }, { label: 'Where', value: 'Reynolds Campus Center' }])
})
test('the place box is left out when there is no place', () => {
  assert.equal(eventBoxes({ startAt: at(19), endAt: at(20), place: '  ' }, NY).length, 2)
})
test('time ranges name am and pm only where they differ', () => {
  assert.equal(eventTime(at(11), at(13), NY), '11 am to 1 pm')
  assert.equal(eventTime(at(7, 30), at(9), NY), '7:30 to 9 am')
})
test('corners get a one line date and a one line time', () => {
  assert.deepEqual(eventCorners({ startAt: at(19), endAt: at(21) }, NY), { date: 'Friday, Dec 11th', time: '7PM\u20139PM' })
})
