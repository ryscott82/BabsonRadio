import { adminDb } from '@/lib/server/admin'
import { HttpError, handle, readJson, requireStaff, str } from '@/lib/server/http'
import { notifyEpisodeReady } from '@/lib/server/episodeNotify'

export const runtime = 'nodejs'

// One-off: send the "View your recorded show" email for an episode that was published before the automatic email existed. { id }
// Each person still only gets it once per episode. Staff only.
export async function POST(req: Request) {
  return handle(async () => {
    await requireStaff(req)
    const id = str((await readJson(req)).id, 100)
    if (!/^[A-Za-z0-9_-]{1,100}$/.test(id)) throw new HttpError(400, 'Bad episode.')
    const snap = await adminDb().collection('episodes').doc(id).get()
    if (!snap.exists || !snap.get('audioPath')) throw new HttpError(404, 'That is not a recorded show.')
    const uids = Array.isArray(snap.get('hostUids')) ? (snap.get('hostUids') as unknown[]).map(String) : []
    const sent = await notifyEpisodeReady(adminDb(), id, String(snap.get('title') ?? 'Your show'), uids, snap.get('source') === 'recording')
    return { ok: true, sent, people: uids.length }
  })
}
