// Babson Sound events: our own (added on babsonradio.com/events by the E-board and admins) and the ones on Belong (CampusGroups), with duplicates shown once.
// Also the .ics feed people subscribe to (events only, never radio shows). No server code and no React, so the tests can run it.

export interface SoundEvent {
  id: string; title: string; startAt: number; endAt: number; place: string; details: string
  /** 'club' = added on our site; 'belong' = read from the Belong calendar. */
  source: 'club' | 'belong'
  /** On Belong too (or only there): the event's page, for "See it on Belong". */
  belongUrl?: string
}

// ── reading Belong's iCalendar feed ─────────────────────────
const unfold = (text: string) => text.replace(/\r\n/g, '\n').replace(/\n[ \t]/g, '')
const unesc = (s: string) => s.replace(/\\n/gi, '\n').replace(/\\,/g, ',').replace(/\\;/g, ';').replace(/\\\\/g, '\\').trim()

/** An iCalendar date or date-time: 20261204T190000Z (UTC), 20261204T190000 with TZID (taken as Eastern, which is what Belong uses), or a whole day 20261204. */
export function icsTime(value: string, params = ''): number {
  const m = value.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/)
  if (!m) return NaN
  const [, y, mo, d, h = '0', mi = '0', s = '0', z] = m
  if (z) return Date.UTC(+y, +mo - 1, +d, +h, +mi, +s)
  // Local time: Belong's feeds are in America/New_York. Work out that day's offset from the zone itself.
  const tz = /TZID=([^;:]+)/.exec(params)?.[1] ?? 'America/New_York'
  const guess = Date.UTC(+y, +mo - 1, +d, +h, +mi, +s)
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
    .formatToParts(new Date(guess)).reduce<Record<string, string>>((a, p) => { a[p.type] = p.value; return a }, {})
  const asTz = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour % 24, +parts.minute, +parts.second)
  return guess + (guess - asTz)
}

/** The events in an iCalendar file. Cancelled events are left out; an event with no end lasts an hour. */
export function parseIcs(text: string): Omit<SoundEvent, 'source'>[] {
  const out: Omit<SoundEvent, 'source'>[] = []
  const blocks = unfold(text).split('BEGIN:VEVENT').slice(1)
  for (const raw of blocks) {
    const body = raw.split('END:VEVENT')[0]
    const f: Record<string, { v: string; p: string }> = {}
    for (const line of body.split('\n')) {
      const i = line.indexOf(':')
      if (i <= 0) continue
      const [name, ...params] = line.slice(0, i).split(';')
      const key = name.toUpperCase()
      if (!f[key]) f[key] = { v: line.slice(i + 1).trim(), p: params.join(';') }
    }
    if ((f.STATUS?.v ?? '').toUpperCase() === 'CANCELLED') continue
    const start = f.DTSTART ? icsTime(f.DTSTART.v, f.DTSTART.p) : NaN
    if (!Number.isFinite(start)) continue
    let end = f.DTEND ? icsTime(f.DTEND.v, f.DTEND.p) : NaN
    if (!Number.isFinite(end) || end <= start) end = start + 3_600_000
    const url = f.URL?.v ?? ''
    out.push({
      id: `belong:${(f.UID?.v ?? `${start}-${f.SUMMARY?.v ?? ''}`).slice(0, 120)}`,
      title: unesc(f.SUMMARY?.v ?? 'Babson Sound event').slice(0, 100),
      startAt: start, endAt: end,
      place: unesc(f.LOCATION?.v ?? '').slice(0, 120),
      details: unesc(f.DESCRIPTION?.v ?? '').replace(/\n{3,}/g, '\n\n').slice(0, 1000),
      ...(/^https:\/\//.test(url) ? { belongUrl: url } : {}),
    })
  }
  return out
}

// ── one list, without duplicates ────────────────────────────
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
const DAY = 86_400_000
const easternDay = (ms: number) => new Date(ms).toLocaleDateString('en-CA', { timeZone: 'America/New_York' })

/** The same event on both: same Eastern day, and the titles match (or one contains the other), or they start within 15 minutes with a shared word. */
export function sameEvent(a: { title: string; startAt: number }, b: { title: string; startAt: number }): boolean {
  if (easternDay(a.startAt) !== easternDay(b.startAt)) return false
  const x = norm(a.title), y = norm(b.title)
  if (!x || !y) return false
  if (x === y || x.includes(y) || y.includes(x)) return true
  if (Math.abs(a.startAt - b.startAt) > 15 * 60_000) return false
  const wa = new Set(x.split(' ').filter(w => w.length > 3))
  return y.split(' ').some(w => w.length > 3 && wa.has(w))
}

/** Ours and Belong's, soonest first, ending after `now`. When both have an event, ours is kept (it is the one the E-board can edit) and it links to Belong. */
export function mergeEvents(club: Omit<SoundEvent, 'source'>[], belong: Omit<SoundEvent, 'source'>[], now = Date.now(), horizonDays = 120): SoundEvent[] {
  const mine: SoundEvent[] = club.map(e => ({ ...e, source: 'club' as const }))
  for (const b of belong) {
    const twin = mine.find(m => sameEvent(m, b))
    if (twin) { if (b.belongUrl && !twin.belongUrl) twin.belongUrl = b.belongUrl; continue }
    mine.push({ ...b, source: 'belong' })
  }
  return mine.filter(e => e.endAt > now && e.startAt < now + horizonDays * DAY).sort((a, b) => a.startAt - b.startAt)
}

// ── the subscribe calendar ──────────────────────────────────
const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n')
const stamp = (ms: number) => new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
function fold(line: string): string {
  const out: string[] = []
  let cur = '', bytes = 0
  for (const ch of line) {
    const n = new TextEncoder().encode(ch).length
    if (bytes + n > (out.length ? 74 : 75)) { out.push(cur); cur = ch; bytes = n } else { cur += ch; bytes += n }
  }
  out.push(cur)
  return out.join('\r\n ')
}

/** "Babson Sound events": a calendar to subscribe to once. It updates itself (calendar apps check it every few hours). Events only, no radio shows. */
export function eventsIcs(events: SoundEvent[], now = Date.now()): string {
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Babson Radio//Babson Sound events//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'X-WR-CALNAME:Babson Sound events', 'X-WR-CALDESC:Events from Babson Sound and Babson Radio. No radio shows.',
    'REFRESH-INTERVAL;VALUE=DURATION:PT6H', 'X-PUBLISHED-TTL:PT6H',
    ...events.flatMap(e => [
      'BEGIN:VEVENT', `UID:${e.id.replace(/[^A-Za-z0-9._:-]/g, '')}@babsonradio.com`, `DTSTAMP:${stamp(now)}`,
      `DTSTART:${stamp(e.startAt)}`, `DTEND:${stamp(e.endAt)}`, `SUMMARY:${esc(e.title)}`,
      ...(e.place ? [`LOCATION:${esc(e.place)}`] : []),
      ...(e.details || e.belongUrl ? [`DESCRIPTION:${esc([e.details, e.belongUrl ? `On Belong: ${e.belongUrl}` : ''].filter(Boolean).join('\n\n'))}`] : []),
      `URL:${e.belongUrl ?? 'https://babsonradio.com/events'}`,
      'END:VEVENT',
    ]),
    'END:VCALENDAR',
  ]
  return lines.map(fold).join('\r\n') + '\r\n'
}
