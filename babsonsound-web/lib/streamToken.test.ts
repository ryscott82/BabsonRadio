import { test } from 'node:test'
import assert from 'node:assert/strict'
import { signStream, verifyStream, STREAM_TTL_MS } from './streamToken.ts'

test('stream links work for their episode, briefly', () => {
  process.env.STREAM_SECRET = 'test-secret'
  const now = 1_800_000_000_000, t = signStream('ep1', now)!
  assert.equal(verifyStream('ep1', t, now + 1000), true)
  assert.equal(verifyStream('ep2', t, now + 1000), false) // another episode
  assert.equal(verifyStream('ep1', t, now + STREAM_TTL_MS + 1), false) // expired
  assert.equal(verifyStream('ep1', t.replace(/.$/, c => (c === 'a' ? 'b' : 'a')), now), false) // tampered
  assert.equal(verifyStream('ep1', '', now), false)
  delete process.env.STREAM_SECRET; delete process.env.CRON_SECRET
  assert.equal(signStream('ep1', now), null) // no secret, no links
})
