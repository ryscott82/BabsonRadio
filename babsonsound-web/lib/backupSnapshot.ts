// The backup site's snapshot: one small public document holding the next two weeks of shows and events, plus the banner message.
// The static backup page (backup-site/index.html) reads it straight from Firestore, so it still works when the main site is down.
// Only what the public schedule already shows goes in (no student names, no emails, no private recordings).

export interface SnapItem { title: string; hosts: string[]; startAt: number; endAt: number; category: string; format: string }
export interface SnapEvent { title: string; place: string; startAt: number; endAt: number }
export interface Snapshot { generatedAt: number; timezone: string; announcement: { text: string } | null; schedule: SnapItem[]; events: SnapEvent[] }

const MAX_ITEMS = 400, MAX_EVENTS = 40, clip = (s: unknown, n: number) => String(s ?? '').slice(0, n)

/** Builds the snapshot from the public schedule feed and the events list. Keeps shows, drops filler blocks, and stays well under Firestore's 1 MB. */
export function buildSnapshot(o: {
  now: number; timezone: string
  schedule: { title: string; hosts: string[]; startAt: number; endAt: number; category: string; format: string; source: string }[]
  events: { title: string; place?: string; startAt: number; endAt: number }[]
  announcement: { text: string } | null
}): Snapshot {
  const schedule = o.schedule
    .filter(i => i.endAt > o.now && i.source !== 'auto')
    .sort((a, b) => a.startAt - b.startAt).slice(0, MAX_ITEMS)
    .map(i => ({ title: clip(i.title, 120), hosts: (i.hosts ?? []).slice(0, 6).map(h => clip(h, 40)), startAt: i.startAt, endAt: i.endAt, category: clip(i.category, 20), format: clip(i.format, 20) }))
  const events = o.events.filter(e => e.endAt > o.now).sort((a, b) => a.startAt - b.startAt).slice(0, MAX_EVENTS)
    .map(e => ({ title: clip(e.title, 120), place: clip(e.place, 80), startAt: e.startAt, endAt: e.endAt }))
  return { generatedAt: o.now, timezone: o.timezone, announcement: o.announcement?.text ? { text: clip(o.announcement.text, 240) } : null, schedule, events }
}
