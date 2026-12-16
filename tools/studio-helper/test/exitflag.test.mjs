import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createExitFlag } from '../lib/exitflag.mjs'

function rig(written) {
  let t = 0, flag = written === undefined ? null : new Date(written * 1000).toISOString()
  const f = createExitFlag({ read: () => { if (flag === null) throw new Error('none'); return flag }, remove: () => { flag = null }, now: () => t })
  return { f, at: s => { t = s * 1000 }, flag: () => flag }
}

test('the flag stands everything down for 30 minutes when the booth stays closed', () => {
  const r = rig(0)
  r.at(60); assert.equal(r.f.active(), true)
  r.at(29 * 60); assert.equal(r.f.active(), true)
  r.at(30 * 60); assert.equal(r.f.active(), false)
})

test('the booth page coming back removes the flag at once', () => {
  const r = rig(0)
  r.at(120); assert.equal(r.f.boothSeen(), true)
  assert.equal(r.flag(), null)
  assert.equal(r.f.active(), false)
})

test('requests in the first 20 s after Exit do not count', () => {
  const r = rig(0)
  r.at(5); assert.equal(r.f.boothSeen(), false)
  assert.equal(r.f.active(), true)
  r.at(21); assert.equal(r.f.boothSeen(), true)
})

test('no flag: nothing to do', () => {
  const r = rig()
  assert.equal(r.f.boothSeen(), false)
  assert.equal(r.f.active(), false)
})
