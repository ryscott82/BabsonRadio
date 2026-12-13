import { test } from 'node:test'
import assert from 'node:assert/strict'
import { EMOJI_GROUPS, searchEmojis } from './emojiList.ts'

test('every emoji has search words and none repeat', () => {
  const all = EMOJI_GROUPS.flatMap(g => g.items)
  for (const [e, w] of all) { assert.ok(e && w, `missing words for ${e}`) }
  assert.equal(new Set(all.map(x => x[0])).size, all.length)
})
test('search finds by word and by start of a word', () => {
  assert.ok(searchEmojis('guitar').some(x => x[0] === '🎸'))
  assert.ok(searchEmojis('pitts').some(x => x[0] === ':pgh-bridge:'))
  assert.ok(searchEmojis('').length > 100)
})
