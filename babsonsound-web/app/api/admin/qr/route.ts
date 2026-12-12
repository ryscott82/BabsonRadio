import { Timestamp } from 'firebase-admin/firestore'
import { adminDb } from '@/lib/server/admin'
import { HttpError, handle, readJson, requireDirector } from '@/lib/server/http'
import { cleanEventCode, cleanQrTarget, QR_DEFAULT_TARGET } from '@/lib/qrRedirect'
import { resetQrMemo } from '@/lib/server/qrRedirect'

export const runtime = 'nodejs'

// Where babsonradio.com/qr1 sends people (E-board and Admins). See lib/qrRedirect.ts.
export async function GET(req: Request) {
  return handle(async () => {
    await requireDirector(req)
    const db = adminDb()
    const [doc, scans] = await Promise.all([db.collection('config').doc('qrRedirect').get(), db.collection('qrScans').get()])
    return {
      target: cleanQrTarget(doc.get('target')) ?? QR_DEFAULT_TARGET,
      events: (doc.get('events') ?? {}) as Record<string, string>,
      scans: Object.fromEntries(scans.docs.map(d => [d.id, Number(d.get('count') ?? 0)])),
    }
  }, { 'Cache-Control': 'no-store' })
}

// { target }                 the main address
// { event: 'code', url }     that event's own address (url empty removes it)
export async function POST(req: Request) {
  return handle(async () => {
    const t = await requireDirector(req)
    const b = await readJson(req)
    const ref = adminDb().collection('config').doc('qrRedirect')
    const base = { updatedAt: Timestamp.now(), updatedBy: t.uid }
    if (typeof b.target === 'string') {
      const target = cleanQrTarget(b.target)
      if (!target) throw new HttpError(400, 'Use an https address on babsonradio.com, belong.babson.edu or babson.edu.')
      await ref.set({ ...base, target }, { merge: true })
    } else if (typeof b.event === 'string') {
      const code = cleanEventCode(b.event)
      if (!code) throw new HttpError(400, 'Give the event code.')
      const url = String(b.url ?? '').trim()
      const events = ((await ref.get()).get('events') ?? {}) as Record<string, string>
      if (url) { const u = cleanQrTarget(url); if (!u) throw new HttpError(400, 'Use an https address on babsonradio.com, belong.babson.edu or babson.edu.'); events[code] = u } else delete events[code]
      await ref.set({ ...base, events }, { merge: true })
    } else throw new HttpError(400, 'Nothing to save.')
    resetQrMemo()
    return { ok: true }
  }, { 'Cache-Control': 'no-store' })
}
