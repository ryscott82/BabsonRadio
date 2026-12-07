import { after } from 'next/server'
import { adminDb } from '@/lib/server/admin'
import { HttpError, handle, readJson, requireUser, str } from '@/lib/server/http'
import { accessOf } from '@/lib/server/access'
import { logEvent } from '@/lib/server/booth'
import { createLiveRequest, liveRequestState, pushStaff } from '@/lib/server/liveRequest'

export const runtime = 'nodejs'

// "Request to go live" from the studio PC: { sessionId }. Trained members with no show booked. The E-board and admins get a push and see
// it on the Admin overview; a yes lets this sign-in go live (the booth's next session refresh carries it). GET ?sessionId= says where it stands.
export async function POST(req: Request) {
  return handle(async () => {
    const t = await requireUser(req)
    const a = await accessOf(t)
    if (a.level === 'guest') throw new HttpError(403, 'This is for Babson, Olin and Wellesley students.', 'BR-PERM-001')
    if (!a.radio) throw new HttpError(403, 'Take the training at babsonradio.com/training to go live.', 'BR-PERM-002')
    const db = adminDb()
    const b = await readJson(req)
    const sessionId = str(b.sessionId, 64)
    if (!sessionId) throw new HttpError(400, 'Sign in on the studio PC first.')
    const u = await db.collection('users').doc(t.uid).get()
    const name = [u.get('firstName'), u.get('lastName')].filter(Boolean).join(' ') || String(u.get('displayName') ?? t.email ?? 'A member')
    const r = await createLiveRequest(db, { sessionId, uid: t.uid, name, email: t.email ?? '' })
    if (r.notify) {
      await logEvent(db, sessionId, t.uid, name, 'live_request', '').catch(() => {})
      after(() => pushStaff(db, name))
    }
    return { status: 'pending' }
  })
}

export async function GET(req: Request) {
  return handle(async () => {
    const t = await requireUser(req)
    const sessionId = str(new URL(req.url).searchParams.get('sessionId'), 64)
    return { status: await liveRequestState(adminDb(), sessionId, t.uid) }
  })
}
