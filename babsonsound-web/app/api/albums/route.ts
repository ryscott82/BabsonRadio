import { adminDb } from '@/lib/server/admin'
import { handle, requireUser } from '@/lib/server/http'
import { albumInfo, creditsMap, savedArt } from '@/lib/server/albums'
import { albumKey } from '@/lib/albumInfo'
import { dayKey, pickAlbums, shelfAlbums, type AlbumCard } from '@/lib/albumPicks'

export const runtime = 'nodejs'

// GET /api/albums: the Library's Albums tab (albums from the station's music, yours first when you rated their songs) and ?shelf=N for the
// records on the shelves. Covers come from the saved album info; a few missing ones are looked up on each call, so they fill in over time.
const FILL_PER_CALL = 4
let filling = false

export async function GET(req: Request) {
  const shelf = Math.min(40, Math.max(0, Number(new URL(req.url).searchParams.get('shelf')) || 0))
  return handle(async () => {
    const db = adminDb()
    const base = [...(await creditsMap()).values()].map(a => ({ key: albumKey(a.artist, a.album), artist: a.artist, album: a.album, year: a.year, art: '' }))
    const art = await savedArt(db, base.map(a => a.key))
    for (const a of base) a.art = art.get(a.key) ?? ''
    // Liked artists, when someone is signed in (a shelf call is the same for everyone, so it skips this).
    const liked = new Map<string, number>()
    if (!shelf && req.headers.get('authorization')) {
      const t = await requireUser(req).catch(() => null)
      if (t) for (const d of (await db.collection('songRatings').where('uid', '==', t.uid).limit(300).get()).docs) {
        const stars = Number(d.get('stars')) || 0
        if (stars >= 4) liked.set(String(d.get('artist') ?? ''), (liked.get(String(d.get('artist') ?? '')) ?? 0) + stars - 3)
      }
    }
    const day = dayKey(Date.now())
    const picks = pickAlbums(base, liked, day)
    // Fill a few covers (one call at a time per server), the ones people see first.
    if (!filling) {
      filling = true
      const todo = picks.filter(a => !a.art).slice(0, FILL_PER_CALL)
      await Promise.allSettled(todo.map(async a => { const i = await albumInfo(db, a.artist, a.album); if (i?.art) a.art = i.art })).finally(() => { filling = false })
    }
    const out: AlbumCard[] = shelf ? shelfAlbums(picks, shelf, day) : picks
    return { day, albums: out, total: base.length, withArt: base.filter(a => a.art).length }
  }, { 'Cache-Control': req.headers.get('authorization') && !shelf ? 'private, max-age=300' : 'public, s-maxage=900, stale-while-revalidate=3600' })
}
