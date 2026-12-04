import { adminDb } from '@/lib/server/admin'
import { HttpError, handle, readJson, requireDirector, str } from '@/lib/server/http'
import { logEvent } from '@/lib/server/booth'
import { decideLiveRequest, pendingLiveRequests } from '@/lib/server/liveRequest'

export const runtime = 'nodejs'

// Requests to go live from the studio PC, for the E-board and admins: GET lists the unanswered ones; POST { id, allow } answers one.
export async function GET(req: Request) {
  return handle(async () => {
    await requireDirector(req)
    return { requests: await pendingLiveRequests(adminDb()) }
  })
}

export async function POST(req: Request) {
  return handle(async () => {
    const t = await requireDirector(req)
    const db = adminDb()
    const b = await readJson(req)
    const id = str(b.id, 64)
    if (!id || typeof b.allow !== 'boolean') throw new HttpError(400, 'Pick allow or not.')
    const u = await db.collection('users').doc(t.uid).get()
    const by = { uid: t.uid, name: [u.get('firstName'), u.get('lastName')].filter(Boolean).join(' ') || String(u.get('displayName') ?? t.email ?? 'Staff') }
    const r = await decideLiveRequest(db, id, b.allow, by)
    await logEvent(db, r.sessionId, r.uid, r.name, b.allow ? 'live_allowed' : 'live_refused', by.name).catch(() => {})
    return { ok: true }
  })
}
