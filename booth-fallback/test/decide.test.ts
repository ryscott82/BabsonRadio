import test from 'node:test'
import assert from 'node:assert/strict'
import { fallbackReason, mayReplay, routeKey } from '../src/decide.ts'

test('only a failed origin sends a request to the fallback', () => {
  assert.equal(fallbackReason({ status: 200 }, false), null)
  assert.equal(fallbackReason({ status: 400, contentType: 'application/json' }, false), null, 'an app 4xx is the real answer')
  assert.equal(fallbackReason({ status: 403, contentType: 'application/json' }, false), null)
  assert.equal(fallbackReason({ status: 402, contentType: 'text/html' }, false), 'origin-402')
  assert.equal(fallbackReason({ status: 429, contentType: 'text/plain' }, false), 'origin-429', 'a platform rate limit is replayed')
  assert.equal(fallbackReason({ status: 429, contentType: 'application/json' }, false), null, 'the app saying "too many tries" stays')
  assert.equal(fallbackReason({ status: 500 }, false), 'origin-500')
  assert.equal(fallbackReason({ status: 503 }, false), 'origin-503')
  assert.equal(fallbackReason({ status: 0, networkError: true }, false), 'network')
  assert.equal(fallbackReason({ status: 0, timedOut: true }, false), 'timeout')
})
test('FORCE_FALLBACK wins over everything', () => assert.equal(fallbackReason({ status: 200 }, true), 'forced'))

test('after a timeout only calls that are harmless to repeat are replayed; hard failures replay everything', () => {
  assert.equal(mayReplay('POST booth/event', 'timeout'), false)
  assert.equal(mayReplay('POST booth/note', 'timeout'), false)
  assert.equal(mayReplay('POST booth/session', 'timeout'), true)
  assert.equal(mayReplay('GET booth/idle', 'timeout'), true)
  assert.equal(mayReplay('POST booth/event', 'origin-502'), true)
  assert.equal(mayReplay('POST booth/note', 'origin-402'), true)
  assert.equal(mayReplay('POST booth/event', 'network'), true)
})

test('routeKey names booth routes and nothing else', () => {
  assert.equal(routeKey('POST', 'https://babsonradio.com/api/booth/session'), 'POST booth/session')
  assert.equal(routeKey('GET', 'https://babsonradio.com/api/booth/recordings/start/'), 'GET booth/recordings/start')
  assert.equal(routeKey('GET', 'https://www.babsonradio.com/api/words/check?q=hi'), 'GET words/check')
  assert.equal(routeKey('GET', 'https://babsonradio.com/api/admin/users'), null)
  assert.equal(routeKey('GET', 'https://babsonradio.com/api/booth'), null)
})
