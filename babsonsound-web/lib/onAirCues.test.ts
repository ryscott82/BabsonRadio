import { test } from 'node:test'
import assert from 'node:assert/strict'
import { AD_WINDOW_MS, adCue, stationIdCue } from './onAirCues.ts'

const at = (h: number, m: number, s = 0) => new Date(2026, 11, 14, h, m, s).getTime()
const top = at(14, 0)

test('station ID: due from the top of the hour, counts down the last 30 s, plays by itself at 7 past', () => {
  assert.equal(stationIdCue(at(13, 59), -1).due, false)
  const a = stationIdCue(at(14, 0, 5), -1)
  assert.equal(a.due, true); assert.equal(a.key, top); assert.equal(a.countdown, 0); assert.equal(a.fire, false)
  assert.equal(stationIdCue(at(14, 6, 35), -1).countdown, 25)
  assert.equal(stationIdCue(at(14, 7, 0), -1).fire, true)
  assert.equal(stationIdCue(at(14, 7, 30), -1).fire, true)      // a late tick still fires once
  assert.equal(stationIdCue(at(14, 9), -1).due, false)           // too late: wait for the next hour
  assert.equal(stationIdCue(at(14, 3), top).due, false)          // played this hour
  assert.equal(stationIdCue(at(15, 1), top).due, true)           // a new hour
})

test('ads: 15 minutes from the break to play them, then they play by themselves', () => {
  const plan = { enabled: true, minutes: [20, 50], lengthSec: 120 }
  assert.equal(adCue(plan, at(14, 19), -1), null)
  const c = adCue(plan, at(14, 20, 10), -1)!
  assert.equal(c.due, true); assert.equal(c.key, at(14, 20)); assert.equal(c.autoAt, at(14, 20) + AD_WINDOW_MS); assert.equal(c.fire, false)
  assert.equal(adCue(plan, at(14, 34, 40), -1)!.countdown, 20)
  assert.equal(adCue(plan, at(14, 35, 0), -1)!.fire, true)
  assert.equal(adCue(plan, at(14, 30), at(14, 20))!.due, false)  // played
  assert.equal(adCue(plan, at(14, 51), at(14, 20))!.key, at(14, 50))
  assert.equal(adCue({ ...plan, enabled: false }, at(14, 21), -1), null)
  assert.equal(adCue(null, at(14, 21), -1), null)
})
