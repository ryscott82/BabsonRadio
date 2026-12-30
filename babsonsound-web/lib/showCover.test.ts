import { test } from 'node:test'
import assert from 'node:assert/strict'
import { coverChips, hostLine, initialsOf, whenText } from './showCover.ts'

const show = { slug: 'learn-to-dj', name: 'Learn to DJ Night', category: 'Music', hostNames: ['Ryan Scott', 'Jun Park'], totalEpisodes: 3 }
// Thursday Jan 7 2027, 8 PM Eastern = Jan 8 01:00 UTC
const thu8 = Date.UTC(2027, 0, 8, 1, 0)

test('weekly shows read as a day of the week', () => {
  assert.equal(whenText([{ source: 'weekly', showSlug: 'learn-to-dj', title: 'x', startAt: thu8 }], show, thu8 - 86400_000), 'Thursdays 8 PM')
})
test('one-off slots give the date', () => {
  assert.equal(whenText([{ source: 'slot', showSlug: '', title: 'Learn to DJ Night', startAt: thu8 + 30 * 60_000 }], show, thu8 - 1), 'Thu, Jan 7, 8:30 PM')
})
test('nothing coming up gives no time', () => assert.equal(whenText([], show, thu8), ''))
test('host line and initials', () => {
  assert.equal(hostLine(['Ryan Scott', 'Jun Park']), 'Ryan Scott and Jun Park')
  assert.equal(hostLine(['A', 'B', 'C']), 'A, B and C')
  assert.equal(initialsOf('Ryan Scott'), 'RS')
})
test('chips', () => {
  assert.deepEqual(coverChips(show, 'Thursdays 8 PM'), ['Thursdays 8 PM', 'Music', '3 episodes'])
  assert.deepEqual(coverChips({ ...show, category: undefined, totalEpisodes: 1 }, ''), ['1 episode'])
})
