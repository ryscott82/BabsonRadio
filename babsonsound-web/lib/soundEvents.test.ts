import test from 'node:test'
import assert from 'node:assert/strict'
import { eventsIcs, icsTime, mergeEvents, parseIcs, sameEvent } from './soundEvents.ts'

const ICS = [
  'BEGIN:VCALENDAR', 'VERSION:2.0',
  'BEGIN:VEVENT', 'UID:abc-1', 'DTSTART;TZID=America/New_York:20261206T210000', 'DTEND;TZID=America/New_York:20261207T000000',
  'SUMMARY:Pub Set: Babson Sound DJs', 'LOCATION:The Pub', 'DESCRIPTION:Four DJs\\, one night.\\nCome by.', 'URL:https://belong.babson.edu/rsvp?id=1', 'END:VEVENT',
  'BEGIN:VEVENT', 'UID:abc-2', 'DTSTART:20261204T000000Z', 'DTEND:20261204T020000Z', 'SUMMARY:Learn to DJ night', 'END:VEVENT',
  'BEGIN:VEVENT', 'UID:abc-3', 'STATUS:CANCELLED', 'DTSTART:20261210T000000Z', 'SUMMARY:Called off', 'END:VEVENT',
  'BEGIN:VEVENT', 'UID:abc-4', 'DTSTART;VALUE=DATE:20261212', 'SUMMARY:Long title that goes on and', ' on past one line', 'END:VEVENT',
  'END:VCALENDAR',
].join('\r\n')

test('Belong calendar: Eastern times, escapes, folded lines, cancelled events left out', () => {
  const ev = parseIcs(ICS)
  assert.equal(ev.length, 3)
  assert.equal(ev[0].title, 'Pub Set: Babson Sound DJs')
  assert.equal(ev[0].startAt, Date.UTC(2026, 11, 7, 2)) // 9 PM Eastern is 2 AM UTC
  assert.equal(ev[0].details, 'Four DJs, one night.\nCome by.')
  assert.equal(ev[0].belongUrl, 'https://belong.babson.edu/rsvp?id=1')
  assert.equal(ev[2].title, 'Long title that goes on andon past one line')
  assert.equal(ev[2].endAt - ev[2].startAt, 3_600_000) // no end: an hour
  assert.equal(icsTime('20260704T120000', 'TZID=America/New_York'), Date.UTC(2026, 6, 4, 16)) // summer time
  assert.ok(Number.isNaN(icsTime('nope')))
})

test('events: ours and Belong\'s, a duplicate shows once (ours kept, with the Belong link)', () => {
  const now = Date.UTC(2026, 11, 1)
  const club = [{ id: 'c1', title: 'Learn to DJ Night', startAt: Date.UTC(2026, 11, 4, 0, 10), endAt: Date.UTC(2026, 11, 4, 2), place: 'Studio', details: '' }]
  const belong = parseIcs(ICS).map(e => (e.id === 'belong:abc-2' ? { ...e, belongUrl: 'https://belong.babson.edu/x' } : e))
  const all = mergeEvents(club, belong, now)
  assert.deepEqual(all.map(e => e.source), ['club', 'belong', 'belong'])
  assert.equal(all[0].id, 'c1'); assert.equal(all[0].belongUrl, 'https://belong.babson.edu/x')
  assert.equal(sameEvent({ title: 'Studio open house', startAt: 0 }, { title: 'Open house in the studio', startAt: 5 * 60_000 }), true)
  assert.equal(sameEvent({ title: 'Studio open house', startAt: 0 }, { title: 'Pub set', startAt: 0 }), false)
  assert.equal(sameEvent({ title: 'Pub set', startAt: Date.UTC(2026, 11, 4, 18) }, { title: 'Pub set', startAt: Date.UTC(2026, 11, 5, 18) }), false) // another day
  assert.equal(mergeEvents(club, [], Date.UTC(2026, 11, 5)).length, 0) // over
})

test('the subscribe calendar: events only, folded at 75 octets', () => {
  const ics = eventsIcs(mergeEvents([], parseIcs(ICS), Date.UTC(2026, 11, 1)), Date.UTC(2026, 11, 1))
  assert.match(ics, /^BEGIN:VCALENDAR\r\n/); assert.match(ics, /X-WR-CALNAME:Babson Sound events/); assert.match(ics, /SUMMARY:Pub Set: Babson Sound DJs/)
  assert.match(ics, /LOCATION:The Pub/); assert.match(ics, /END:VCALENDAR\r\n$/)
  assert.ok(ics.split('\r\n').every(l => new TextEncoder().encode(l).length <= 75))
})
