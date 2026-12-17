import { Timestamp } from 'firebase-admin/firestore'
import { adminDb } from '@/lib/server/admin'
import { HttpError, handle, readJson, requireAdmin, str } from '@/lib/server/http'

export const runtime = 'nodejs'

// Songs members asked for on the booth PC. Admins.
// GET: { wishes: [{ id, name, text, status: 'new' | 'done', at (ms) }] } newest first, 300 at most.
// POST { id, status: 'new' | 'done' }: mark one as on the booth PC (done) or back to new.
export async function GET(req: Request) {
  return handle(async () => {
    await requireAdmin(req)
    const s = await adminDb().collection('studioSongWishes').orderBy('at', 'desc').limit(300).get()
    return { wishes: s.docs.map(d => ({ id: d.id, name: String(d.get('name') ?? ''), text: String(d.get('text') ?? ''), status: d.get('status') === 'done' ? 'done' : 'new', at: (d.get('at') as Timestamp).toMillis() })) }
  })
}

export async function POST(req: Request) {
  return handle(async () => {
    await requireAdmin(req)
    const b = await readJson(req)
    const id = str(b.id, 64)
    if (!id || id.includes('/')) throw new HttpError(400, 'id is required.')
    await adminDb().collection('studioSongWishes').doc(id).update({ status: b.status === 'done' ? 'done' : 'new' })
    return { ok: true }
  })
}
