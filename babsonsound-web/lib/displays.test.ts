import test from 'node:test'
import assert from 'node:assert/strict'
import { AT_TTL_MS, boardScenes, cleanDisplayName, listenersShown, minutesLeft, readAt, scanUrl, validDisplayId, voteBars, type BoardData } from './displays.ts'

const data = (p: Partial<BoardData> = {}): BoardData => ({ now: 0, listenersToday: 0, display: null, vote: null, next: null, ...p })

test('a screen name is one clean line of at most 40 characters', () => {
  assert.equal(cleanDisplayName('  The   Foundry \n'), 'The Foundry')
  assert.equal(cleanDisplayName('<b>PMC</b> lobby'), 'b PMC /b lobby')
  assert.equal(cleanDisplayName('x'.repeat(80)).length, 40)
  assert.equal(cleanDisplayName(''), ''); assert.equal(cleanDisplayName(null), ''); assert.equal(cleanDisplayName(5), '')
})

test('ids are short lowercase letters and digits', () => {
  assert.ok(validDisplayId('k7x2m9'))
  for (const bad of ['', 'K7X2M9', 'abc', 'a b c d e f', 'x'.repeat(30), '../etc', null, 4]) assert.equal(validDisplayId(bad), false, String(bad))
})

test('a scan link names the screen, or says it came from a board', () => {
  assert.equal(scanUrl('k7x2m9', 'vote'), 'https://babsonradio.com/d/k7x2m9?s=vote')
  assert.equal(scanUrl(null, 'join'), 'https://babsonradio.com/?src=board&s=join')
  assert.equal(scanUrl('../x', 'join'), 'https://babsonradio.com/?src=board&s=join', 'a bad id never reaches the link')
})

test('the board always shows the numbers and the sign-up card, and the vote and next show only when there is something', () => {
  assert.deepEqual(boardScenes(null), ['stats', 'join'])
  assert.deepEqual(boardScenes(data({ vote: { blockEnd: 1, threshold: 3, options: [] } })), ['stats', 'join'])
  assert.deepEqual(boardScenes(data({ vote: { blockEnd: 1, threshold: 3, options: [{ label: 'A', count: 0 }] }, next: { title: 'T', startAt: 1, hosts: '' } })), ['stats', 'vote', 'next', 'join'])
})

test("today's listeners never drop below the people on the stream now", () => {
  assert.equal(listenersShown(40, 12), 40)
  assert.equal(listenersShown(5, 12), 12)
  assert.equal(listenersShown(-3, 0), 0)
})

test('vote bars: the top three, the leader full', () => {
  const b = voteBars([{ label: 'A', count: 2 }, { label: 'B', count: 8 }, { label: 'C', count: 4 }, { label: 'D', count: 1 }])
  assert.deepEqual(b.map(x => [x.label, x.pct]), [['B', 100], ['C', 50], ['A', 25]])
  assert.deepEqual(voteBars([{ label: 'A', count: 0 }]).map(x => x.pct), [0])
  assert.deepEqual(voteBars([]), [])
})

test('time left', () => {
  assert.equal(minutesLeft(61_000, 0), '2 min'); assert.equal(minutesLeft(0, 0), ''); assert.equal(minutesLeft(3_900_000, 0), '1 h 5 min'); assert.equal(minutesLeft(3_600_000, 0), '1 h')
})

test('a phone remembers where it was scanned for 12 hours', () => {
  const at = 1_000_000
  assert.deepEqual(readAt({ id: 'k7x2m9', name: 'The Foundry', at }, at + 1000), { id: 'k7x2m9', name: 'The Foundry', at })
  assert.equal(readAt({ id: 'k7x2m9', name: 'The Foundry', at }, at + AT_TTL_MS + 1), null)
  assert.equal(readAt({ id: 'BAD', name: 'x', at }, at), null)
  assert.equal(readAt({ id: 'k7x2m9', name: '', at }, at), null)
  assert.equal(readAt(null, at), null)
})

test('trivia and leaders scenes and links', () => {
  assert.deepEqual(boardScenes(data({ leaders: [{ name: 'Sam K.', pts: 250 }] })), ['stats', 'leaders', 'join'])
  assert.deepEqual(boardScenes(data({ leaders: [] })), ['stats', 'join'])
  assert.equal(scanUrl(null, 'trivia'), 'https://babsonradio.com/trivia?src=board')
  assert.equal(scanUrl('abc123', 'trivia'), 'https://babsonradio.com/d/abc123?s=trivia')
})
