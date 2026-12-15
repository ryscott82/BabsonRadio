import test from 'node:test'
import assert from 'node:assert/strict'
import { resolveLoginName } from './loginName.ts'

test('a bare username becomes a Babson address', () => assert.equal(resolveLoginName(' RScott1 '), 'rscott1@babson.edu'))
test('Olin and Wellesley usernames use their suffix', () => {
  assert.equal(resolveLoginName('jdoe-olin'), 'jdoe@olin.edu')
  assert.equal(resolveLoginName('jdoe-wellesley'), 'jdoe@wellesley.edu')
})
test('anything with an @ is untouched (lowercased)', () => assert.equal(resolveLoginName('Me@Gmail.com'), 'me@gmail.com'))
test('empty and junk stay as they are', () => { assert.equal(resolveLoginName(''), ''); assert.equal(resolveLoginName('a b!'), 'ab!') })
