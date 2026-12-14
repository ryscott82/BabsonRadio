import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildSnapshot } from './backupSnapshot.ts'

test('the snapshot keeps upcoming shows and events only, and never filler blocks', () => {
  const now = 1_800_000_000_000, H = 3_600_000
  const s = buildSnapshot({
    now, timezone: 'America/New_York',
    schedule: [
      { title: 'Late Show', hosts: ['Sam'], startAt: now + 5 * H, endAt: now + 6 * H, category: 'talk', format: 'show', source: 'weekly' },
      { title: 'Early Show', hosts: ['Priya'], startAt: now + H, endAt: now + 2 * H, category: 'music', format: 'live', source: 'slot' },
      { title: 'Old Show', hosts: [], startAt: now - 5 * H, endAt: now - 4 * H, category: '', format: 'show', source: 'weekly' },
      { title: 'Pop Hits', hosts: [], startAt: now, endAt: now + H, category: '', format: 'playlist', source: 'auto' },
    ],
    events: [{ title: 'Open mic', place: 'Sorenson', startAt: now + 9 * H, endAt: now + 10 * H }, { title: 'Past', startAt: now - 9 * H, endAt: now - 8 * H }],
    announcement: { text: 'Finals week' },
  })
  assert.deepEqual(s.schedule.map(i => i.title), ['Early Show', 'Late Show'])
  assert.deepEqual(s.events.map(e => e.title), ['Open mic'])
  assert.equal(s.announcement?.text, 'Finals week'); assert.equal(buildSnapshot({ now, timezone: 'x', schedule: [], events: [], announcement: { text: '' } }).announcement, null)
  assert.ok(JSON.stringify(s).length < 2000)
  assert.equal(JSON.stringify(s).includes('hostUids'), false)
})
