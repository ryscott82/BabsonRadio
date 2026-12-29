import { AggregateField, Timestamp, type Firestore } from 'firebase-admin/firestore'
import { hoursOf } from '@/lib/listenTotals'
import { adminDb } from '@/lib/server/admin'
import { handle, requireStaff } from '@/lib/server/http'

export const runtime = 'nodejs'

// The listening log: who listened, when, for how long. Staff only (it names people).
export async function GET(req: Request) {
  return handle(async () => {
    await requireStaff(req)
    const db = adminDb()
    const q = new URL(req.url).searchParams.get('days')
    const allTime = q === 'all' // all time: running totals, plus the most recent sessions for the list and the chart
    const days = allTime ? 0 : Math.min(30, Math.max(1, Number(q) || 7))
    const log = db.collection('listenSessions')
    const all = allTime
      ? await log.orderBy('start', 'desc').limit(500).get()
      : await log.where('start', '>', Timestamp.fromMillis(Date.now() - days * 86_400_000)).orderBy('start', 'desc').limit(1500).get()
    const names = new Map<string, string>()
    const hidden = new Set<string>() // the App Review demo account is kept out of every admin list
    const uids = [...new Set(all.docs.map(d => String(d.get('uid'))))]
    for (let i = 0; i < uids.length; i += 100) {
      const docs = await db.getAll(...uids.slice(i, i + 100).map(u => db.collection('users').doc(u)))
      for (const u of docs) {
        if (u.get('demo') === true) { hidden.add(u.id); continue }
        const n = [u.get('firstName') ?? u.get('displayName'), u.get('lastName')].filter(Boolean).join(' ')
        names.set(u.id, n || String(u.get('email') ?? u.id))
      }
    }
    const snap = { docs: all.docs.filter(d => !hidden.has(String(d.get('uid')))), size: all.size }
    const sessions = snap.docs.map(d => {
      const start = (d.get('start') as Timestamp).toMillis()
      const end = (d.get('end') as Timestamp).toMillis()
      return {
        uid: String(d.get('uid')), name: names.get(String(d.get('uid'))) ?? 'Unknown', platform: String(d.get('platform') ?? 'web'),
        label: String(d.get('label') ?? ''), start, end, minutes: Math.round(((d.get('seconds') as number | undefined) ?? (end - start) / 1000) / 60),
      }
    })
    const hours = new Array(24).fill(0) // listening minutes by hour of day (UTC; the page shifts it to local time)
    for (const s of sessions) for (let t = s.start; t < s.end; t += 600_000) hours[new Date(t).getUTCHours()] += Math.min(10, (s.end - t) / 60_000)
    return {
      days, truncated: allTime ? snap.size >= 500 : snap.size >= 1500,
      ...(allTime ? { allTime: await allTimeTotals(db) } : {}),
      uniqueListeners: uids.length - hidden.size, sessions: sessions.length,
      totalHours: Math.round(sessions.reduce((a, s) => a + s.minutes, 0) / 6) / 10,
      hoursUtc: hours.map(Math.round),
      list: sessions.slice(0, 500),
    }
  })
}

/**
 * Every listen ever (not unique people) and every hour streamed, from the running counters in ops/listenTotals
 * (lib/server/liveData.ts recordPresence). The first time, sessions from before the counters existed are added from the log.
 */
async function allTimeTotals(db: Firestore) {
  const ref = db.collection('ops').doc('listenTotals')
  let doc = await ref.get()
  if (doc.get('seeded') !== true) {
    const cutoff = doc.exists && doc.createTime ? doc.createTime : Timestamp.now()
    const agg = (await db.collection('listenSessions').where('start', '<', cutoff)
      .aggregate({ count: AggregateField.count(), sum: AggregateField.sum('seconds') }).get()).data()
    await db.runTransaction(async tx => {
      const cur = await tx.get(ref)
      if (cur.get('seeded') === true) return
      tx.set(ref, {
        sessions: Number(cur.get('sessions') ?? 0) + agg.count, seconds: Number(cur.get('seconds') ?? 0) + (agg.sum || 0),
        seeded: true, seededBefore: cutoff,
      }, { merge: true })
    })
    doc = await ref.get()
  }
  return { listens: Number(doc.get('sessions') ?? 0), hours: hoursOf(Number(doc.get('seconds') ?? 0)) }
}
