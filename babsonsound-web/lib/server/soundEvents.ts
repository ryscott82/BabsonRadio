import 'server-only'
import { Timestamp, type Firestore } from 'firebase-admin/firestore'
import { mergeEvents, parseIcs, type SoundEvent } from '../soundEvents'

// Babson Sound events for the Events page and the subscribe calendar: our own (collection clubEvents) and the ones on Belong.
// Belong: set BELONG_ICAL_URL in Vercel to the group's calendar link (belong.babson.edu/ics_helper, "Copy Link" next to Babson Sound).
// Without it only our own events show. Both are kept 10 minutes per server; adding, changing or deleting one of ours clears it.
let cache: { at: number; events: SoundEvent[] } | null = null
let belongCache: { at: number; list: Omit<SoundEvent, 'source'>[] } | null = null
const TTL = 10 * 60_000

export const forgetEvents = () => { cache = null }

async function clubEvents(db: Firestore, now: number): Promise<Omit<SoundEvent, 'source'>[]> {
  const snap = await db.collection('clubEvents').where('endAt', '>=', Timestamp.fromMillis(now)).orderBy('endAt').limit(100).get()
  return snap.docs.map(d => ({
    id: d.id, title: String(d.get('title') ?? ''), startAt: (d.get('startAt') as Timestamp).toMillis(), endAt: (d.get('endAt') as Timestamp).toMillis(),
    place: String(d.get('place') ?? ''), details: String(d.get('details') ?? ''),
  }))
}

async function belongEvents(now: number): Promise<Omit<SoundEvent, 'source'>[]> {
  const url = (process.env.BELONG_ICAL_URL ?? '').trim().replace(/^webcal:/, 'https:')
  if (!/^https:\/\//.test(url)) return []
  if (belongCache && now - belongCache.at < TTL) return belongCache.list
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(10_000), headers: { Accept: 'text/calendar' } })
    if (!res.ok) throw new Error(`Belong answered ${res.status}`)
    const list = parseIcs((await res.text()).slice(0, 2_000_000))
    belongCache = { at: now, list }
    return list
  } catch (e) {
    console.error('[events] Belong calendar:', e instanceof Error ? e.message : e)
    return belongCache?.list ?? [] // keep the last good copy if Belong is down
  }
}

export async function soundEvents(db: Firestore, now = Date.now()): Promise<SoundEvent[]> {
  if (cache && now - cache.at < TTL) return cache.events
  const [club, belong] = await Promise.all([clubEvents(db, now), belongEvents(now)])
  const events = mergeEvents(club, belong, now)
  cache = { at: now, events }
  return events
}
