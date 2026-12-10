import { adminDb } from '@/lib/server/admin'
import { handle, requireStaff } from '@/lib/server/http'
import { backfillShowIds } from '@/lib/server/liveEpisode'

export const runtime = 'nodejs'

// One tap for staff: give every recorded (audio) episode that has no show a show, so it appears on the Library shelves. Makes the show if needed. Sends no email.
export async function POST(req: Request) {
  return handle(async () => {
    await requireStaff(req)
    const db = adminDb()
    const snap = await db.collection('episodes').where('source', 'in', ['live', 'recording']).get()
    const fixed = await backfillShowIds(db, snap.docs, 500)
    return { ok: true, checked: snap.size, fixed }
  })
}
