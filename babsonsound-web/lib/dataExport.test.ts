import test from 'node:test'
import assert from 'node:assert/strict'
import { cleanProfile, exportWaitMs, jsonSafe, EXPORT_COOLDOWN_MS } from './dataExport.ts'

test('timestamps become ISO dates and nesting is kept', () => {
  const ts = { toMillis: () => Date.UTC(2026, 11, 15) }
  assert.deepEqual(jsonSafe({ a: ts, b: [ts, 1], c: undefined }), { a: '2026-12-15T00:00:00.000Z', b: ['2026-12-15T00:00:00.000Z', 1], c: null })
})
test('encrypted and internal profile fields are left out', () => {
  const p = cleanProfile({ firstName: 'Sam', ageData: 'x.y.z', phoneHash: 'h', phoneEncrypted: 'e', level: 'student' })
  assert.deepEqual(p, { firstName: 'Sam', level: 'student' })
})
test('one export per day', () => {
  assert.equal(exportWaitMs(null, 1000), 0)
  assert.equal(exportWaitMs(1000, 1000 + EXPORT_COOLDOWN_MS), 0)
  assert.equal(exportWaitMs(1000, 2000), EXPORT_COOLDOWN_MS - 1000)
})
