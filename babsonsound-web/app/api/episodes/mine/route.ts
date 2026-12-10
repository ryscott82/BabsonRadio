import { adminDb } from '@/lib/server/admin'
import { handle, requireMember } from '@/lib/server/http'
import { adultStatus } from '@/lib/server/publicContent'
import { toEpisode } from '@/lib/server/episodes'
import { crewForRecording } from '@/lib/server/recordings'
import { backfillShowIds, publishLiveEpisode } from '@/lib/server/liveEpisode'
import { needsEpisode } from '@/lib/recordingsCore'

export const runtime = 'nodejs'

/** My own recent recordings that never reached the library (the site was told late, or it failed): make their episodes now. A few at a time, never throws. */
async function healMine(uid: string) {
  try {
    const db = adminDb()
    const snap = await db.collection('recordings').where('uid', '==', uid).get()
    const now = Date.now()
    const todo = snap.docs.filter(d => needsEpisode({
      status: String(d.get('status') ?? ''), azuracastPath: String(d.get('azuracastPath') ?? ''), episodeId: String(d.get('episodeId') ?? ''),
      createdAt: d.get('createdAt')?.toMillis?.() ?? 0,
    }, now)).slice(0, 3)
    for (const d of todo) {
      try {
        if (!Array.isArray(d.get('crewUids'))) {
          const crew = await crewForRecording(db, { uid, sessionId: String(d.get('sessionId') ?? ''), bookingId: String(d.get('bookingId') ?? '') })
          if (crew.length) await d.ref.update({ crewUids: crew })
        }
        await publishLiveEpisode(db, d.id, 1)
      } catch (e) { console.error('[recording heal]', d.id, e) }
    }
  } catch (e) { console.error('[recording heal]', e) }
}

// Recorded shows I was part of (I hosted, or was in the studio crew or on the booking), newest first, with whether I may make them public. { status, items }
// Each item has `deleteRequested` when staff are asked to delete it.
export async function GET(req: Request) {
  return handle(async () => {
    const t = await requireMember(req)
    const db = adminDb()
    await healMine(t.uid)
    const [status, snap] = await Promise.all([
      adultStatus(db, t.uid),
      db.collection('episodes').where('hostUids', 'array-contains', t.uid).limit(100).get(),
    ])
    await backfillShowIds(db, snap.docs) // older live episodes with no show never reached the Library
    const items = snap.docs.map(d => ({ ...toEpisode(d.id, d.data()), deleteRequested: !!d.get('deleteRequest'), rating: String(d.get('rating') ?? '') }))
      .sort((a, b) => b.publishedAt - a.publishedAt)
      .map(({ hostUids: _h, ...o }) => o) // eslint-disable-line @typescript-eslint/no-unused-vars -- account ids stay on the server
    return { status, items }
  }, { 'Cache-Control': 'private, no-store' })
}
