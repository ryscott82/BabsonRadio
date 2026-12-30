import { adminDb } from '@/lib/server/admin'
import { albumInfo } from '@/lib/server/albums'

export const runtime = 'nodejs'

// The album behind the cover: GET /api/album?artist=...&album=... gives the track list, Apple Music and Spotify links, facts and credits.
// Credits come from data/album-credits.json; the rest from iTunes once, saved in Firestore for everyone (lib/server/albums.ts).
// The edge keeps each answer a day, so a crowd opening the same album costs one lookup.
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams
  const artist = (q.get('artist') ?? '').trim().slice(0, 120), album = (q.get('album') ?? '').trim().slice(0, 200), title = (q.get('title') ?? '').trim().slice(0, 200)
  if (!album) return Response.json({ info: null }, { status: 400 })
  const info = await albumInfo(adminDb(), artist, album, title).catch(e => { console.error('[album]', e); return null })
  return Response.json({ info }, { headers: { 'Cache-Control': info ? 'public, s-maxage=86400, stale-while-revalidate=86400' : 'public, s-maxage=600' } })
}
