import test from 'node:test'
import assert from 'node:assert/strict'
import { canClaim, cleanCode, codeProblem, linkOf, progressOf, suggestCode } from './referrals.ts'

test('cleanCode makes a tidy slug or refuses', () => {
  assert.equal(cleanCode(' Ryan Scott '), 'ryan-scott')
  assert.equal(cleanCode('rscott1'), 'rscott1')
  assert.equal(cleanCode('a_b__c'), 'a-b-c')
  assert.equal(cleanCode('ab'), null)
  assert.equal(cleanCode('x'.repeat(25)), null)
  assert.equal(cleanCode(5), null)
})

test('codeProblem refuses reserved and bad codes', () => {
  assert.equal(codeProblem('admin'), 'That one is reserved. Try another.')
  assert.ok(codeProblem('!!'))
  assert.equal(codeProblem('dj-ryan'), null)
})

test('suggestCode starts from the username', () => {
  assert.equal(suggestCode('rscott1', 'Ryan'), 'rscott1')
  assert.equal(suggestCode('', 'Ryan'), 'ryan')
  assert.match(suggestCode('admin', ''), /^admin-[a-z2-9]{4}$/)
  assert.equal(linkOf('rscott1'), 'https://babsonradio.com/r/rscott1')
})

test('canClaim: new accounts only, once, never yourself', () => {
  const now = Date.now()
  const base = { joinedAt: now - 60_000, now, ownerUid: 'a', uid: 'b' }
  assert.equal(canClaim(base), true)
  assert.equal(canClaim({ ...base, ownerUid: 'b' }), false)
  assert.equal(canClaim({ ...base, referredBy: 'c' }), false)
  assert.equal(canClaim({ ...base, joinedAt: now - 8 * 86_400_000 }), false)
  assert.equal(canClaim({ ...base, ownerUid: null }), false)
})

test('progressOf', () => {
  assert.deepEqual(progressOf(5, 10), { count: 5, quota: 10, met: false, pct: 50 })
  assert.deepEqual(progressOf(12, 10), { count: 12, quota: 10, met: true, pct: 100 })
  assert.deepEqual(progressOf(3, 0), { count: 3, quota: 0, met: false, pct: 0 })
})
