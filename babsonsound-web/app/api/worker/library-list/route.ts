import { adminDb } from '@/lib/server/admin'
import { HttpError, handle, readJson } from '@/lib/server/http'
import { requireWorker } from '@/lib/server/worker'
import { saveLibrary } from '@/lib/server/studioLibrary'

export const runtime = 'nodejs'

// POST { songs: [{ a: artist, t: title, al?: album }] } (up to 60,000). The studio PC sends its whole music list after a scan; it replaces the last one.
// Members search it on the Studio page (Add your songs), so they can see what is already on the booth PC.
export async function POST(req: Request) {
  return handle(async () => {
    await requireWorker(req)
    const b = await readJson(req)
    if (!Array.isArray(b.songs) || b.songs.length > 200_000) throw new HttpError(400, 'songs must be a list.')
    return { kept: await saveLibrary(adminDb(), b.songs) }
  })
}
