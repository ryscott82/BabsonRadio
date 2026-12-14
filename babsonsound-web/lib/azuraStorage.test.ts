import { test } from 'node:test'
import assert from 'node:assert/strict'
import { bannerOn, level, parseQuota, purgePlan, stageFor, daysLeft } from './azuraStorage.ts'

const GB = 1e9, DAY = 86_400_000

test('quota is read from AzuraCast and levels follow the thresholds', () => {
  const q = parseQuota({ used_bytes: '80000000000', quota_bytes: '100000000000', num_files: 900 })!
  assert.equal(q.usedPercent, 80); assert.equal(level(q.usedPercent), 'watch')
  assert.equal(level(86), 'high'); assert.equal(level(96), 'critical'); assert.equal(level(10), 'ok')
  assert.equal(parseQuota({}), null)
  assert.equal(parseQuota({ used_bytes: 5, quota_bytes: null })!.quotaBytes, null) // unlimited plan
})

test('deleted recordings go after a year, or oldest first when space is tight', () => {
  const now = 1_800_000_000_000
  const items = [
    { id: 'old', deletedAt: now - 400 * DAY, bytes: 5 * GB },
    { id: 'a', deletedAt: now - 100 * DAY, bytes: 5 * GB },
    { id: 'b', deletedAt: now - 10 * DAY, bytes: 5 * GB },
  ]
  const roomy = purgePlan(items, parseQuota({ used_bytes: 50 * GB, quota_bytes: 100 * GB })!, now)
  assert.deepEqual(roomy.expired, ['old']); assert.deepEqual(roomy.forSpace, [])
  const tight = purgePlan(items, parseQuota({ used_bytes: 90 * GB, quota_bytes: 100 * GB })!, now)
  assert.deepEqual(tight.expired, ['old']); assert.deepEqual(tight.forSpace, ['a', 'b']) // 85% after the expired one, then oldest first
})

test('renewal reminders: a banner from 14 days out, emails at 30/7/1, pushes at 14/3/1', () => {
  assert.equal(stageFor(30)!.email, true); assert.equal(stageFor(30)!.banner, false)
  assert.equal(stageFor(14)!.push, true); assert.equal(stageFor(1)!.tone, 'urgent'); assert.equal(stageFor(5), null)
  assert.equal(bannerOn(15), false); assert.equal(bannerOn(2), true)
  assert.equal(daysLeft(10 * DAY + 1, 0), 11)
})

test('the real Asura response (strings for bytes, null file count) is read correctly', () => {
  const q = parseQuota({ used: '686.7 MB', used_bytes: '720145407', used_percent: 2, available: '50.0 GB', available_bytes: '53687091200', quota: '50.0 GB', quota_bytes: '53687091200', is_full: false, num_files: 128 })!
  assert.equal(q.usedBytes, 720145407); assert.equal(q.quotaBytes, 53687091200); assert.equal(q.usedPercent, 1.3); assert.equal(q.numFiles, 128)
  assert.equal(parseQuota({ used_bytes: '0', quota_bytes: '21474836480', num_files: null })!.numFiles, 0)
})
