import 'server-only'
import { Timestamp, type Firestore } from 'firebase-admin/firestore'
import { getApps } from 'firebase-admin/app'
import { getMessaging } from 'firebase-admin/messaging'
import { HttpError } from './http'
import { LIVE_ALLOW_MS, LIVE_REQUEST_RENOTIFY_MS, LIVE_REQUEST_WAIT_MS, requestPush, requestState, type LiveRequestDoc, type LiveRequestStatus } from '../liveRequest'

// Requests to go live from the studio PC (no show booked). boothLiveRequests/{sessionId}: one per studio sign-in, admin SDK only.

const col = (db: Firestore) => db.collection('boothLiveRequests')
const ms = (v: unknown) => (v as Timestamp | undefined)?.toMillis?.() ?? 0

function shape(d: FirebaseFirestore.DocumentSnapshot): LiveRequestDoc | null {
  if (!d.exists) return null
  return { uid: String(d.get('uid') ?? ''), status: d.get('status'), at: ms(d.get('at')), decidedAt: ms(d.get('decidedAt')), until: ms(d.get('until')), byName: String(d.get('byName') ?? '') }
}

/** Where this sign-in's request stands (one read). */
export async function liveRequestState(db: Firestore, sessionId: string, uid: string, now = Date.now()): Promise<LiveRequestStatus> {
  if (!sessionId) return 'none'
  return requestState(shape(await col(db).doc(sessionId).get()), uid, now)
}

/** Ask. The session must be this person's and still open. Returns whether the staff should get a push (not again within 10 minutes). */
export async function createLiveRequest(db: Firestore, o: { sessionId: string; uid: string; name: string; email: string }, now = Date.now()): Promise<{ notify: boolean }> {
  const s = await db.collection('boothSessions').doc(o.sessionId).get()
  if (!s.exists || s.get('uid') !== o.uid || s.get('endedAt')) throw new HttpError(404, 'That studio session is over. Sign in again.', 'BR-BTH-003')
  const ref = col(db).doc(o.sessionId)
  return db.runTransaction(async tx => {
    const prev = shape(await tx.get(ref))
    const st = requestState(prev, o.uid, now)
    if (st === 'allowed') return { notify: false }
    const recent = st === 'pending' && now - (prev?.at ?? 0) < LIVE_REQUEST_RENOTIFY_MS
    if (st === 'pending' && recent) return { notify: false }
    tx.set(ref, { uid: o.uid, name: o.name, email: o.email, sessionId: o.sessionId, status: 'pending', at: Timestamp.fromMillis(now) })
    return { notify: true }
  })
}

export interface PendingLiveRequest { id: string; name: string; email: string; at: number }
/** Unanswered requests from the last 30 minutes, newest first. */
export async function pendingLiveRequests(db: Firestore, now = Date.now()): Promise<PendingLiveRequest[]> {
  const snap = await col(db).where('status', '==', 'pending').limit(20).get()
  return snap.docs.map(d => ({ id: d.id, name: String(d.get('name') ?? ''), email: String(d.get('email') ?? ''), at: ms(d.get('at')) }))
    .filter(r => now - r.at < LIVE_REQUEST_WAIT_MS).sort((a, b) => b.at - a.at)
}

/** Allow or say no. Only an unanswered request can be decided (the first answer wins). */
export async function decideLiveRequest(db: Firestore, id: string, allow: boolean, by: { uid: string; name: string }, now = Date.now()): Promise<{ uid: string; name: string; sessionId: string }> {
  const ref = col(db).doc(id)
  return db.runTransaction(async tx => {
    const d = await tx.get(ref)
    if (!d.exists) throw new HttpError(404, 'That request is gone.')
    if (d.get('status') !== 'pending') throw new HttpError(409, d.get('status') === 'allowed' ? `Already allowed${d.get('byName') ? ` by ${d.get('byName')}` : ''}.` : `Already answered${d.get('byName') ? ` by ${d.get('byName')}` : ''}.`)
    if (now - ms(d.get('at')) >= LIVE_REQUEST_WAIT_MS) throw new HttpError(409, 'That request is too old. They can ask again from the studio.')
    tx.update(ref, {
      status: allow ? 'allowed' : 'denied', decidedAt: Timestamp.fromMillis(now), by: by.uid, byName: by.name,
      ...(allow ? { until: Timestamp.fromMillis(now + LIVE_ALLOW_MS) } : {}),
    })
    return { uid: String(d.get('uid')), name: String(d.get('name') ?? ''), sessionId: id }
  })
}

/** Push to every phone of every admin and E-board member (someone is waiting in the studio, so it goes to all their devices). Never throws. */
export async function pushStaff(db: Firestore, name: string): Promise<number> {
  try {
    if (!getApps().length) return 0
    const staff = await db.collection('users').where('level', 'in', ['admin', 'director']).select().get()
    const uids = staff.docs.map(d => d.id)
    const tokens: string[] = []
    for (let i = 0; i < uids.length; i += 30) {
      const snap = await db.collection('deviceTokens').where('uid', 'in', uids.slice(i, i + 30)).get()
      tokens.push(...snap.docs.map(d => d.id))
    }
    if (!tokens.length) return 0
    const msg = requestPush(name)
    const res = await getMessaging(getApps()[0]).sendEachForMulticast({
      tokens, notification: { title: msg.title, body: msg.body.slice(0, 160) }, data: { kind: 'golive' }, apns: { payload: { aps: { sound: 'default' } } },
    })
    return res.successCount
  } catch (e) {
    console.error('[golive push]', e)
    return 0
  }
}
