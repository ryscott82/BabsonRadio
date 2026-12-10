import { adminDb } from '@/lib/server/admin'
import { HttpError, handle, readJson, requireMember, str } from '@/lib/server/http'
import { accessOf } from '@/lib/server/access'
import { assertClean } from '@/lib/server/wordFilter'
import { cleanEpisodeEdit } from '@/lib/recordingsCore'
import { slugify } from '@/lib/server/episodes'

export const runtime = 'nodejs'

// A host (or anyone who was in the studio crew) edits ONE recorded show: { episodeId, title, description, category }. E-board and Admin may too.
// Words are checked with the same filter as everywhere else. The recording keeps its own title in step.
export async function POST(req: Request) {
  return handle(async () => {
    const t = await requireMember(req)
    const b = await readJson(req)
    const id = str(b.episodeId, 100)
    if (!/^[A-Za-z0-9_-]{1,100}$/.test(id)) throw new HttpError(400, 'Bad episode.')
    const edit = cleanEpisodeEdit(b)
    if ('error' in edit) throw new HttpError(400, edit.error)
    const db = adminDb()
    const ref = db.collection('episodes').doc(id)
    const snap = await ref.get()
    if (!snap.exists) throw new HttpError(404, 'Episode not found.', 'BR-EPI-001')
    const isHost = ((snap.get('hostUids') as string[] | undefined) ?? []).includes(t.uid)
    if (!isHost) { const l = (await accessOf(t)).level; if (l !== 'admin' && l !== 'director') throw new HttpError(403, 'Only a host of this show can change it.', 'BR-PUB-005') }
    await assertClean(db, edit.title, edit.description)
    // A live or recorded show is named after its title; keep the show name and link in step unless it was named separately.
    const same = String(snap.get('showName') ?? '') === String(snap.get('title') ?? '')
    await ref.update({ title: edit.title, description: edit.description, category: edit.category, ...(same ? { showName: edit.title, showSlug: slugify(edit.title) } : {}) })
    const recId = String(snap.get('recordingId') ?? '')
    if (recId) await db.collection('recordings').doc(recId).update({ title: edit.title }).catch(() => {})
    return { ok: true }
  })
}
