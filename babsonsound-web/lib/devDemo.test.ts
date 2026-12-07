import { test } from 'node:test'
import assert from 'node:assert/strict'
import { demoLevelFor } from './devDemo.ts'

test('dev demo sign-in: is off in production, whatever the address says', () => {
  assert.equal(demoLevelFor('production', 'localhost', '?demo=admin', null), null)
  assert.equal(demoLevelFor('production', 'localhost', '', 'admin'), null)
  assert.equal(demoLevelFor(undefined, 'localhost', '?demo=admin', null), null)
  assert.equal(demoLevelFor('test', 'localhost', '?demo=admin', null), null)
})
test('dev demo sign-in: is off on any real host, even in development', () => {
  assert.equal(demoLevelFor('development', 'babsonradio.com', '?demo=admin', null), null)
  assert.equal(demoLevelFor('development', 'localhost.evil.com', '?demo=admin', null), null)
  assert.equal(demoLevelFor('development', '192.168.1.5', '?demo=admin', 'admin'), null)
})
test('dev demo sign-in: turns on from the address on localhost and remembers it, and ?demo=off ends it', () => {
  assert.equal(demoLevelFor('development', 'localhost', '?demo=admin', null), 'admin')
  assert.equal(demoLevelFor('development', '127.0.0.1', '?demo=student', null), 'student')
  assert.equal(demoLevelFor('development', 'localhost', '', 'director'), 'director')
  assert.equal(demoLevelFor('development', 'localhost', '?demo=off', 'admin'), null)
  assert.equal(demoLevelFor('development', 'localhost', '?demo=root', null), null)
})
