import 'server-only'
import { randomBytes } from 'node:crypto'
import { FieldValue, Timestamp, type Firestore } from 'firebase-admin/firestore'
import { localParts } from '../autoschedule'
import { cleanDisplayName, validDisplayId, type BoardData } from '../displays'
import { loadConfig } from './autoschedule'
import { findBad, loadBlocked } from './wordFilter'

// Named screens and "listeners today". Collections:
//   displays/{id}                 { name, createdBy, createdAt, day, hereToday, recent: [{ n, at }] }   hereToday is for `day`; a new day starts it again at 1
//   displays/{id}/joins/{day_uid} one per person per screen per day (what makes "here today" count each person once)
//   dayStats/{day}                { listeners }   different signed-in people who tuned in or joined a screen that day
//   dayStats/{day}/uids/{uid}     the "already counted" marks (they carry `exp`, so a Firestore TTL policy on `exp` clears them after 3 days)
// Everything is read and written by the server (the rules deny clients), and the board reads one cached answer (GET /api/board).

const DAY_MS = 86_400_000
const MAX_PER_PERSON = 6

/** The station-local date, e.g. "2026-11-22". */
export async function dayKey(db: Firestore, now = Date.now()): Promise<string> {
  const tz = (await loadConfig(db).catch(() => null))?.timezone ?? 'America/New_York'
  const p = localParts(now, tz)
  return `${p.y}-${String(p.m).padStart(2, '0')}-${String(p.d).padStart(2, '0')}`
}

// ── Listeners today ──
const counted = new Set<string>() // "day:uid" this server instance has already counted
let todayCache: { day: string; at: number; n: number } | null = null

/** Count this person once for today. Cheap to call often: after the first time it is answered from memory. */
export async function noteListenerToday(db: Firestore, uid: string, now = Date.now()): Promise<void> {
  const day = await dayKey(db, now)
  const key = `${day}:${uid}`
  if (counted.has(key)) return
  const mark = db.collection('dayStats').doc(day).collection('uids').doc(uid)
  await db.runTransaction(async tx => {
    if ((await tx.get(mark)).exists) return
    const exp = Timestamp.fromMillis(now + 3 * DAY_MS)
    tx.set(mark, { at: now, exp })
    tx.set(db.collection('dayStats').doc(day), { day, listeners: FieldValue.increment(1), exp }, { merge: true })
  })
  if (counted.size > 5000) counted.clear()
  counted.add(key)
  todayCache = null
}

/** Different people who tuned in today. Read at most every 30 s per server instance. */
export async function listenersToday(db: Firestore, now = Date.now()): Promise<number> {
  const day = await dayKey(db, now)
  if (todayCache && todayCache.day === day && now - todayCache.at < 30_000) return todayCache.n
  const n = Number((await db.collection('dayStats').doc(day).get()).get('listeners') ?? 0) || 0
  todayCache = { day, at: now, n }
  return n
}

// ── Screens ──
const newId = () => { const a = 'abcdefghjkmnpqrstuvwxyz23456789'; const b = randomBytes(6); return Array.from(b, x => a[x % a.length]).join('') }

/** Name a new screen, or rename one you made (pass its id). Throws an Error with a plain sentence when the name or the count is not allowed. */
export async function saveDisplay(db: Firestore, uid: string, rawName: unknown, id?: string, now = Date.now()): Promise<{ id: string; name: string }> {
  const name = cleanDisplayName(rawName)
  if (!name) throw new Error('Give the screen a name, like "The Foundry".')
  if (findBad(name, await loadBlocked(db).catch(() => []))) throw new Error('Pick a different name for the screen.')
  if (id) {
    if (!validDisplayId(id)) throw new Error('That screen was not found.')
    const ref = db.collection('displays').doc(id)
    const d = await ref.get()
    if (!d.exists) throw new Error('That screen was not found.')
    if (d.get('createdBy') !== uid) throw new Error('Only the person who named this screen can rename it.')
    await ref.update({ name })
    forget(id)
    return { id, name }
  }
  const mine = await db.collection('displays').where('createdBy', '==', uid).limit(MAX_PER_PERSON + 1).get()
  if (mine.size >= MAX_PER_PERSON) throw new Error(`You already have ${MAX_PER_PERSON} named screens. Use one of those.`)
  const nid = newId()
  await db.collection('displays').doc(nid).set({ name, createdBy: uid, createdAt: Timestamp.fromMillis(now), day: '', hereToday: 0, recent: [] })
  return { id: nid, name }
}

interface Disp { name: string; hereToday: number; recent: { n: string; at: number }[] }
const memo = new Map<string, { at: number; v: Disp | null }>()
const forget = (id: string) => { memo.delete(id) }

/** A screen's name and who is here today. Read at most every 15 s per server instance. null when there is no such screen. */
export async function getDisplay(db: Firestore, id: string, now = Date.now()): Promise<Disp | null> {
  if (!validDisplayId(id)) return null
  const hit = memo.get(id)
  if (hit && now - hit.at < 15_000) return hit.v
  const [d, day] = await Promise.all([db.collection('displays').doc(id).get(), dayKey(db, now)])
  const v: Disp | null = d.exists
    ? { name: String(d.get('name') ?? ''), hereToday: d.get('day') === day ? Number(d.get('hereToday') ?? 0) || 0 : 0,
        recent: d.get('day') === day && Array.isArray(d.get('recent')) ? (d.get('recent') as { n: string; at: number }[]).slice(-5) : [] }
    : null
  if (memo.size > 200) memo.clear()
  memo.set(id, { at: now, v })
  return v
}

/** This person is at this screen today: counted once for the screen and once for today's listeners. Returns the screen, or null if it does not exist. */
export async function joinDisplay(db: Firestore, id: string, uid: string, now = Date.now()): Promise<Disp | null> {
  if (!validDisplayId(id)) return null
  const ref = db.collection('displays').doc(id)
  const day = await dayKey(db, now)
  const join = ref.collection('joins').doc(`${day}_${uid}`)
  const user = await db.collection('users').doc(uid).get()
  const first = user.get('invisible') === true ? '' : String(user.get('firstName') ?? '').trim().slice(0, 20)
  const found = await db.runTransaction(async tx => {
    const [d, j] = await Promise.all([tx.get(ref), tx.get(join)])
    if (!d.exists) return false
    if (j.exists) return true
    tx.set(join, { uid, at: now, exp: Timestamp.fromMillis(now + 3 * DAY_MS) })
    const same = d.get('day') === day
    const recent = ((same && Array.isArray(d.get('recent')) ? d.get('recent') : []) as { n: string; at: number }[]).concat(first ? [{ n: first, at: now }] : []).slice(-5)
    tx.update(ref, { day, hereToday: same ? FieldValue.increment(1) : 1, recent })
    return true
  })
  if (!found) return null
  forget(id)
  await noteListenerToday(db, uid, now).catch(() => {})
  return getDisplay(db, id, now)
}

export type { BoardData }
