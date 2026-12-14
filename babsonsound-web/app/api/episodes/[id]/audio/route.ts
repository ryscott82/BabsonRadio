import { adminDb } from '@/lib/server/admin'
import { HttpError, handle } from '@/lib/server/http'
import { requireLibrary } from '@/lib/server/guests'
import { signStream } from '@/lib/streamToken'

export const runtime = 'nodejs'

// Where to play an audio episode (a live show from the archive): { url }. The link is short-lived and the audio is streamed by /api/episodes/{id}/stream, so AzuraCast's public
// on-demand list can stay off and nobody can get a recording just by knowing its address. Students only, unless a host made the episode public.
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const { id } = await ctx.params
    if (!/^[A-Za-z0-9_-]{1,100}$/.test(id)) throw new HttpError(400, 'Bad episode.')
    const snap = await adminDb().collection('episodes').doc(id).get()
    if (!snap.exists || !snap.get('azUniqueId')) throw new HttpError(404, 'Episode not found.')
    if (snap.get('visibility') !== 'public') await requireLibrary(req)
    // The fake episodes from npm run seed:test play a test tone, only on the emulators.
    if (String(snap.get('azUniqueId')).startsWith('test-') && process.env.FIRESTORE_EMULATOR_HOST) return { url: '/api/test-audio' }
    if (!snap.get('azMediaId')) throw new HttpError(404, 'Episode not found.')
    const t = signStream(id)
    if (!t) throw new HttpError(503, 'Audio is not set up yet.')
    return { url: `/api/episodes/${encodeURIComponent(id)}/stream?t=${t}` }
  })
}
