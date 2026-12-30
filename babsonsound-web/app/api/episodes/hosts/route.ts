import { FieldValue } from 'firebase-admin/firestore'
import { adminDb } from '@/lib/server/admin'
import { HttpError, handle, readJson, requireMember, str } from '@/lib/server/http'
import { accessOf } from '@/lib/server/access'
import { resolveGuests } from '@/lib/server/studioBook'
import { adultStatus } from '@/lib/server/publicContent'

export const runtime = 'nodejs'

const MAX_HOSTS = 8

// Add or remove a host on a recorded show after it aired: { episodeId, add: '<id from /api/people/suggest>' } or { episodeId, remove: '<host id>' }.
// Any host of the show (or E-board / Admin) may do it. The added person must have an account; a show that is public only takes adult hosts,
// because everyone in public content must be 18 or older. A show always keeps at least one host.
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
    const hosts = ((snap.get('hostUids') as string[] | undefined) ?? []).map(String)
    if (!hosts.includes(t.uid)) { const l = (await accessOf(t)).level; if (l !== 'admin' && l !== 'director') throw new HttpError(403, 'Only a host of this show can change its hosts.', 'BR-PUB-005') }

    if (typeof b.remove === 'string') {
      const uid = str(b.remove, 128)
      if (!hosts.includes(uid)) return { ok: true }
      if (hosts.length <= 1) throw new HttpError(400, 'A show needs at least one host.')
      await ref.update({ hostUids: FieldValue.arrayRemove(uid) })
      return { ok: true }
    }

    const pick = str(b.add, 200)
    if (!pick) throw new HttpError(400, 'Pick someone to add.')
    const [g] = await resolveGuests(db, t.uid, [{ id: pick, name: '', email: '' }])
    let uid = g.uid ?? ''
    if (!uid) {
      const u = await db.collection('users').where('email', '==', g.email.toLowerCase()).limit(1).get()
      uid = u.docs[0]?.id ?? ''
    }
    if (!uid) throw new HttpError(400, `${g.name} doesn't have a Babson Radio account yet. Send them your invite link first.`)
    if (hosts.includes(uid)) return { ok: true }
    if (hosts.length >= MAX_HOSTS) throw new HttpError(400, `A show can have up to ${MAX_HOSTS} hosts.`)
    const who = await db.collection('users').doc(uid).get()
    if (who.get('level') === 'guest') throw new HttpError(400, 'Hosts must be students.')
    if (snap.get('visibility') === 'public' && (await adultStatus(db, uid)) !== 'adult')
      throw new HttpError(400, 'This show is public, and everyone in public shows must be 18 or older. Make it students only first, or pick someone else.')
    await ref.update({ hostUids: FieldValue.arrayUnion(uid) })
    return { ok: true, name: g.name }
  })
}
