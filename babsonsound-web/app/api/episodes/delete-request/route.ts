import { FieldValue, Timestamp } from 'firebase-admin/firestore'
import { adminDb } from '@/lib/server/admin'
import { HttpError, handle, readJson, requireMember, str } from '@/lib/server/http'

export const runtime = 'nodejs'

// A host asks staff to delete ONE recorded show: { episodeId, reason?, cancel? }. Nothing is deleted here: the E-board approves or declines it
// (Shows > Recording deletions). { cancel: true } takes the request back. Asking again while one is waiting changes nothing.
export async function POST(req: Request) {
  return handle(async () => {
    const t = await requireMember(req)
    const b = await readJson(req)
    const id = str(b.episodeId, 100)
    if (!/^[A-Za-z0-9_-]{1,100}$/.test(id)) throw new HttpError(400, 'Bad episode.')
    const db = adminDb()
    const ref = db.collection('episodes').doc(id)
    const snap = await ref.get()
    if (!snap.exists) throw new HttpError(404, 'Episode not found.', 'BR-EPI-001')
    if (!((snap.get('hostUids') as string[] | undefined) ?? []).includes(t.uid)) throw new HttpError(403, 'Only a host of this show can ask to delete it.', 'BR-PUB-005')
    if (b.cancel === true) { await ref.update({ deleteRequest: FieldValue.delete() }); return { ok: true, requested: false } }
    if (snap.get('deleteRequest')) return { ok: true, requested: true }
    const u = await db.collection('users').doc(t.uid).get()
    const name = [u.get('firstName'), u.get('lastName')].filter(Boolean).join(' ') || String(u.get('displayName') ?? t.email ?? 'Member')
    await ref.update({ deleteRequest: { uid: t.uid, name, reason: str(b.reason, 300), at: Timestamp.now() } })
    return { ok: true, requested: true }
  })
}
