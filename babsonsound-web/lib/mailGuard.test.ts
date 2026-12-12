import test from 'node:test'
import assert from 'node:assert/strict'
import { MAIL_LIMITS, alertsCrossed, counterKeys, decideSend, roomLeft } from './mailGuard.ts'

const c = (day: number, month: number, bulkDay = 0) => ({ day, month, bulkDay })

test('the hard caps are Resend’s Free plan: 100 a day, 3,000 a month', () => {
  assert.equal(MAIL_LIMITS.dayHard, 100); assert.equal(MAIL_LIMITS.monthHard, 3000)
})

test('priority A sends up to the hard caps and never past them', () => {
  assert.equal(decideSend('A', c(99, 2999)).ok, true)
  assert.deepEqual(decideSend('A', c(100, 10)), { ok: false, wait: 'tomorrow', why: 'daily limit reached' })
  assert.equal(decideSend('A', c(5, 3000)).ok === false && (decideSend('A', c(5, 3000)) as { wait: string }).wait, 'next-month')
})

test('priority A may use the reserve that B and C may not', () => {
  assert.equal(decideSend('A', c(95, 2800)).ok, true)
  const b = decideSend('B', c(95, 100)); assert.equal(b.ok, false); assert.equal((b as { wait: string }).wait, 'tomorrow')
  const m = decideSend('B', c(10, 2700)); assert.equal(m.ok, false); assert.equal((m as { wait: string }).wait, 'next-month')
})

test('routine mail stops at 90 a day and 2,700 a month', () => {
  assert.equal(decideSend('B', c(89, 2699)).ok, true)
  assert.equal(decideSend('B', c(90, 0)).ok, false)
  assert.equal(decideSend('B', c(0, 2700)).ok, false)
})

test('bulk mail uses at most 60 of a day and nothing after 2,000 in the month', () => {
  assert.equal(decideSend('C', c(59, 100, 59)).ok, true)
  const day = decideSend('C', c(60, 100, 60)); assert.equal(day.ok, false); assert.equal((day as { wait: string }).wait, 'tomorrow')
  const mon = decideSend('C', c(10, 2000, 10)); assert.equal(mon.ok, false); assert.equal((mon as { wait: string }).wait, 'next-month')
  assert.equal(decideSend('C', c(89, 1999, 0)).ok, true) // other mail in the day does not stop bulk until the routine ceiling
  assert.equal(decideSend('C', c(90, 1999, 0)).ok, false)
})

test('a month that is full blocks everything, including A, until next month', () => {
  for (const p of ['A', 'B', 'C'] as const) assert.equal(decideSend(p, c(0, 3000)).ok, false, p)
})

test('room left per priority', () => {
  assert.equal(roomLeft('A', c(0, 0)), 100)
  assert.equal(roomLeft('B', c(0, 0)), 90)
  assert.equal(roomLeft('C', c(0, 0)), 60)
  assert.equal(roomLeft('C', c(85, 0, 20)), 5)
  assert.equal(roomLeft('B', c(0, 2690)), 10)
  assert.equal(roomLeft('A', c(100, 0)), 0)
})

test('owner alerts fire once when a count crosses the line', () => {
  assert.deepEqual(alertsCrossed({ day: 10, month: 2099 }, { day: 11, month: 2100 }).map(a => a.key), ['month70'])
  assert.deepEqual(alertsCrossed({ day: 79, month: 100 }, { day: 80, month: 101 }).map(a => a.key), ['day80'])
  assert.deepEqual(alertsCrossed({ day: 80, month: 2100 }, { day: 81, month: 2101 }), [])
  assert.deepEqual(alertsCrossed({ day: 1, month: 2699 }, { day: 2, month: 2700 }).map(a => a.key), ['month90'])
})

test('counter keys use Eastern time, so late evening does not roll over early', () => {
  assert.deepEqual(counterKeys(Date.parse('2026-12-12T03:30:00Z')), { day: '2026-12-11', month: '2026-12' })
  assert.deepEqual(counterKeys(Date.parse('2026-12-31T23:30:00Z')), { day: '2026-12-31', month: '2026-12' })
  assert.deepEqual(counterKeys(Date.parse('2027-01-01T04:59:00Z')), { day: '2026-12-31', month: '2026-12' })
})
