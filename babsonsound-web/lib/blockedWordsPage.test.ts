import test from 'node:test'
import assert from 'node:assert/strict'
import { adminBody, canEditList, directorBody, newWordCount, parseWords } from './blockedWordsPage.ts'

test('words are split on lines and commas, lowercased and de-duplicated', () => {
  assert.deepEqual(parseWords(' Foo, bar\nFOO\n\n baz '), ['foo', 'bar', 'baz'])
})

test("a Director's save sends the strictness and no words", () => {
  const b = directorBody('crude')
  assert.deepEqual(b, { level: 'crude' })
  assert.ok(!('words' in b))
})

test("an Admin's save sends the list as edited and the level", () => {
  assert.deepEqual(adminBody('a\nb', 'crude'), { words: ['a', 'b'], level: 'crude' })
})

test('only an Admin edits the word list (a Director gets the strictness and Try a phrase)', () => {
  assert.equal(canEditList(true), true)
  assert.equal(canEditList(false), false)
})

test('counts only new words', () => {
  assert.equal(newWordCount(['one'], 'one, two, three'), 2)
})
