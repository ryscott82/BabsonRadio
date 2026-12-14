import { adminDb } from '@/lib/server/admin'
import { station } from '@/lib/server/azuracast'
import { verifyStream } from '@/lib/streamToken'

export const runtime = 'nodejs'

// Plays one archived show. The browser arrives with a short-lived link from /api/episodes/{id}/audio (which already checked who may listen);
// this checks only the link, then streams the file from AzuraCast with the station key, so AzuraCast's public on-demand list can stay off.
// Range requests are passed along so seeking works.
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params
  const t = new URL(req.url).searchParams.get('t') ?? ''
  if (!/^[A-Za-z0-9_-]{1,100}$/.test(id) || !verifyStream(id, t)) return new Response('This link has expired. Go back and press play again.', { status: 403 })
  const snap = await adminDb().collection('episodes').doc(id).get()
  const mediaId = Number(snap.get('azMediaId') ?? 0)
  const base = (process.env.AZURACAST_URL ?? '').replace(/\/+$/, '')
  if (!snap.exists || !mediaId || !base) return new Response('Not found.', { status: 404 })
  const range = req.headers.get('range')
  const up = await fetch(`${base}/api/station/${station()}/file/${mediaId}/play`, {
    headers: { 'X-API-Key': process.env.AZURACAST_API_KEY ?? '', ...(range ? { Range: range } : {}) },
    signal: AbortSignal.timeout(25_000),
  })
  if (!up.ok && up.status !== 206) return new Response('The recording is not available.', { status: 502 })
  const h = new Headers({ 'Cache-Control': 'private, no-store', 'Accept-Ranges': 'bytes', 'Content-Type': up.headers.get('content-type') ?? 'audio/mpeg' })
  for (const k of ['content-length', 'content-range']) { const v = up.headers.get(k); if (v) h.set(k, v) }
  return new Response(up.body, { status: up.status, headers: h })
}
