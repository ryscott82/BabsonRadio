import { FieldValue } from 'firebase-admin/firestore'
import { adminDb } from '@/lib/server/admin'
import { HttpError, handle, readJson, requireDirector, str } from '@/lib/server/http'
import { deleteRecording } from '@/lib/server/recordings'
import { revokeConsent } from '@/lib/server/publicContent'

export const runtime = 'nodejs'

// Hosts ask to delete a recorded show; the E-board (and Admins) decide here. { items: [{ id, title, requestedBy, reason, at, visibility, duration }] }
export async function GET(req: Request) {
  return handle(async () => {
    await requireDirector(req)
    const snap = await adminDb().collection('episodes').orderBy('deleteRequest.at').limit(100).get()
    return {
      items: snap.docs.map(d => ({
        id: d.id, title: String(d.get('title') ?? ''), requestedBy: String(d.get('deleteRequest.name') ?? ''), reason: String(d.get('deleteRequest.reason') ?? ''),
        at: (d.get('deleteRequest.at') as { toMillis?: () => number } | undefined)?.toMillis?.() ?? 0, visibility: d.get('visibility') === 'public' ? 'public' : 'private',
        duration: Number(d.get('duration') ?? 0),
      })),
    }
  })
}

// { episodeId, action: 'approve' | 'deny' }. Approving deletes the show from the library and its file from AzuraCast; denying just clears the request.
export async function POST(req: Request) {
  return handle(async () => {
    await requireDirector(req)
    const b = await readJson(req)
    const id = str(b.episodeId, 100)
    if (!/^[A-Za-z0-9_-]{1,100}$/.test(id)) throw new HttpError(400, 'Bad episode.')
    const db = adminDb()
    const ref = db.collection('episodes').doc(id)
    const snap = await ref.get()
    if (!snap.exists || !snap.get('deleteRequest')) throw new HttpError(404, 'No deletion request for that show.')
    if (b.action === 'deny') { await ref.update({ deleteRequest: FieldValue.delete() }); return { ok: true } }
    if (b.action !== 'approve') throw new HttpError(400, 'Approve or deny.')
    await revokeConsent(db, snap.get('publicConsentId')).catch(() => {})
    const recId = String(snap.get('recordingId') ?? '')
    if (recId) await deleteRecording(db, recId, { uid: '', staff: true }).catch(e => { console.error('[recording delete]', e) })
    await ref.delete()
    return { ok: true }
  })
}
