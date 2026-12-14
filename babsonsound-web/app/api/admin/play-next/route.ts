import { Timestamp } from 'firebase-admin/firestore'
import { adminDb } from '@/lib/server/admin'
import { HttpError, handle, readJson, requireDirector, str } from '@/lib/server/http'
import { azPlayNext, azSearchSongs, azSkip, azuraConfigured } from '@/lib/server/azuracast'
import { accessOf } from '@/lib/server/access'

export const runtime = 'nodejs'

// E-board and Admins. GET ?q=… searches the library; POST { requestId, label } plays that song next, ahead of votes and the schedule.
// POST { now: true } is Admin only: it queues the song and skips the one playing, so it starts right away.
export async function GET(req: Request) {
  return handle(async () => {
    await requireDirector(req)
    const q = (new URL(req.url).searchParams.get('q') ?? '').trim().slice(0, 80)
    if (q.length < 2) return { songs: [] }
    if (!azuraConfigured()) throw new HttpError(503, 'The radio controls are not connected yet.', 'BR-HST-003')
    try { return { songs: await azSearchSongs(q) } }
    catch (e) { console.error('[play-next search]', e); throw new HttpError(502, 'Could not search the library.', 'BR-HST-003') }
  })
}

export async function POST(req: Request) {
  return handle(async () => {
    const t = await requireDirector(req)
    const b = await readJson(req)
    const requestId = str(b.requestId, 200)
    if (!requestId) throw new HttpError(400, 'Choose a song first.')
    const now = b.now === true
    if (now && (await accessOf(t)).level !== 'admin') throw new HttpError(403, 'Only admins can play a song right away.', 'BR-PERM-002')
    if (!azuraConfigured()) throw new HttpError(503, 'The radio controls are not connected yet.', 'BR-HST-003')
    try { await azPlayNext(requestId); if (now) await azSkip() }
    catch (e) {
      console.error('[play-next]', e)
      throw new HttpError(502, 'The radio did not accept that. The song’s playlist must allow requests, and the key needs station permissions.', 'BR-HST-003')
    }
    await adminDb().collection('hostActions').add({ uid: t.uid, action: now ? 'play-now' : 'play-next', song: str(b.label, 160), show: '(admin)', at: Timestamp.now() })
    return { ok: true }
  })
}
