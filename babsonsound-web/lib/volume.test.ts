import { test } from 'node:test'
import assert from 'node:assert/strict'
import { UNITY, dbOf, gainOf, boostOf, labelOf, savedPos, isSafariEngine, MIN_DB, MAX_DB } from './volume.ts'

test('scale runs -12 to +5 with 0 dB at unity', () => {
  assert.equal(dbOf(0), MIN_DB)
  assert.equal(dbOf(1), MAX_DB)
  assert.ok(Math.abs(dbOf(UNITY)) < 1e-9)
})

test('gain: off at the stop, -12 dB just after, 1 from 0 dB up', () => {
  assert.equal(gainOf(0), 0)
  assert.ok(Math.abs(gainOf(0.01) - Math.pow(10, dbOf(0.01) / 20)) < 1e-9)
  assert.ok(Math.abs(gainOf(UNITY) - 1) < 1e-9)
  assert.equal(gainOf(1), 1)
  assert.ok(gainOf(0.3) < gainOf(0.5))
})

test('boost only above 0 dB, up to +5', () => {
  assert.equal(boostOf(0.5), 0)
  assert.ok(Math.abs(boostOf(1) - 5) < 1e-9)
})

test('labels', () => {
  assert.equal(labelOf(0), 'Off')
  assert.equal(labelOf(UNITY), '0 dB')
  assert.equal(labelOf(1), '+5 dB')
  assert.equal(labelOf(0.05), '-11 dB')
})

test('old saved volumes keep the same level', () => {
  assert.ok(Math.abs(dbOf(savedPos(NaN, 0.75)!)) < 1e-9)          // old 100% = 0 dB
  assert.ok(Math.abs(dbOf(savedPos(NaN, 0.375)!) - -6.02) < 0.01)  // old 50% = -6 dB
  assert.equal(dbOf(savedPos(NaN, 0.05)!), MIN_DB)                 // very quiet clamps to the bottom of the scale
  assert.equal(dbOf(savedPos(NaN, 1)!), MAX_DB)                    // old +6 dB clamps to +5
  assert.equal(savedPos(0.4, 0.75), 0.4)                            // the new value wins
  assert.equal(savedPos(NaN, NaN), null)
})

test('safari detection', () => {
  const mac = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15'
  const chrome = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36'
  const ios = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/130.0 Mobile/15E148 Safari/604.1'
  const ff = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:131.0) Gecko/20100101 Firefox/131.0'
  assert.equal(isSafariEngine(mac), true)
  assert.equal(isSafariEngine(chrome), false)
  assert.equal(isSafariEngine(ios), true)
  assert.equal(isSafariEngine(ff), false)
  assert.equal(isSafariEngine(mac.replace('Version/18.0 ', ''), true), true) // iPad asking for the desktop site
})
