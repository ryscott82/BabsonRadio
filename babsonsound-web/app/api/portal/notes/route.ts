import { Timestamp } from 'firebase-admin/firestore'
import { adminDb } from '@/lib/server/admin'
import { HttpError, handle, readJson, requirePeopleStaff, str } from '@/lib/server/http'
import { accessOf } from '@/lib/server/access'
import { canDeleteNote, shapeNote } from '@/lib/staffNotes'

export const runtime = 'nodejs'

// Notes and notices for the e-board (collection `staffNotes`, admin SDK only). E-board, BabsonARTS and Admins read and write them.
// An "important" note shows at the top of the E-board overview. Only the writer, BabsonARTS or an Admin can remove one.
export async function GET(req: Request) {
  return handle(async () => {
    const t = await requirePeopleStaff(req)
    const level = (await accessOf(t)).level
    const snap = await adminDb().collection('staffNotes').orderBy('at', 'desc').limit(100).get()
    return { notes: snap.docs.map(d => { const n = shapeNote(d.id, d.data()); return { ...n, canDelete: canDeleteNote(level, n.byUid, t.uid) } }) }
  }, { 'Cache-Control': 'private, no-store' })
}

// { text, important? }
export async function POST(req: Request) {
  return handle(async () => {
    const t = await requirePeopleStaff(req)
    const b = await readJson(req)
    const text = str(b.text, 1000)
    if (!text) throw new HttpError(400, 'Write the note first.')
    const db = adminDb()
    const u = await db.collection('users').doc(t.uid).get()
    const name = [u.get('firstName') ?? u.get('displayName') ?? '', u.get('lastName') ?? ''].join(' ').trim() || 'Staff'
    const ref = await db.collection('staffNotes').add({ text, important: b.important === true, byUid: t.uid, byName: name, byLevel: (await accessOf(t)).level, at: Timestamp.now() })
    return { ok: true, id: ref.id }
  })
}

// { id }
export async function DELETE(req: Request) {
  return handle(async () => {
    const t = await requirePeopleStaff(req)
    const id = str((await readJson(req)).id, 128)
    if (!id) throw new HttpError(400, 'Pick a note.')
    const ref = adminDb().collection('staffNotes').doc(id)
    const d = await ref.get()
    if (!d.exists) return { ok: true }
    if (!canDeleteNote((await accessOf(t)).level, String(d.get('byUid') ?? ''), t.uid)) throw new HttpError(403, 'Only the writer, BabsonARTS or an Admin can remove a note.')
    await ref.delete()
    return { ok: true }
  })
}
