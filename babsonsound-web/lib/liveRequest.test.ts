import { test } from 'node:test'
import assert from 'node:assert/strict'
import { LIVE_ALLOW_MS, LIVE_REQUEST_WAIT_MS, mayRequest, requestKey, requestPush, requestState } from './liveRequest.ts'

const now = 1_800_000_000_000
test('request state', () => {
  assert.equal(requestState(null, 'u', now), 'none')
  assert.equal(requestState({ uid: 'u', status: 'pending', at: now - 1000 }, 'u', now), 'pending')
  assert.equal(requestState({ uid: 'u', status: 'pending', at: now - LIVE_REQUEST_WAIT_MS }, 'u', now), 'none')
  assert.equal(requestState({ uid: 'u', status: 'allowed', at: now, until: now + LIVE_ALLOW_MS }, 'u', now), 'allowed')
  assert.equal(requestState({ uid: 'u', status: 'allowed', at: now, until: now - 1 }, 'u', now), 'none')
  assert.equal(requestState({ uid: 'u', status: 'denied', at: now }, 'u', now), 'denied')
  assert.equal(requestState({ uid: 'someone else', status: 'allowed', at: now, until: now + 1e6 }, 'u', now), 'none')
})

test('who may ask', () => {
  assert.equal(mayRequest({ canGoLive: false, radio: true, level: 'student' }), true)
  assert.equal(mayRequest({ canGoLive: true, radio: true, level: 'student' }), false)
  assert.equal(mayRequest({ canGoLive: false, radio: false, level: 'student' }), false)
  assert.equal(mayRequest({ canGoLive: false, radio: true, level: 'guest' }), false)
})

test('small key', () => {
  assert.equal(requestKey('none', true).main, 'Request to go live')
  assert.equal(requestKey('pending', true).disabled, true)
  assert.equal(requestKey('denied', true).disabled, false)
  assert.equal(requestKey('denied', true).main, 'Request denied')
  assert.equal(requestKey('none', false).disabled, true)
  assert.match(requestPush('Sam Lee').body, /Sam Lee/)
})
