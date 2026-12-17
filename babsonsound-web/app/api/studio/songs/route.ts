import { Timestamp } from 'firebase-admin/firestore'
import { adminDb } from '@/lib/server/admin'
import { HttpError, handle, readJson, requireUser, str } from '@/lib/server/http'
import { requireStudioBadge } from '@/lib/server/studioBook'
import { loadLibrary } from '@/lib/server/studioLibrary'
import { firstNameOf } from '@/lib/server/names'
import { assertClean } from '@/lib/server/wordFilter'
import { inLibrary, parseWishes, searchSongs } from '@/lib/studioSongs'

export const runtime = 'nodejs'

// Add your songs. Members with the Studio badge.
// GET ?q=: search the booth PC's music list: { total, updated, results: [{ a, t, al? }] } (40 at most; no q gives just the total).
// POST { text, bookingId? }: songs you want on the booth PC, one per line ("Artist - Song" or "Song by Artist"), up to 25 at a time and 100 a day.
//   Reply { added: [text], already: [text] }: "already" are on the booth PC, so nothing is saved for them.
export async function GET(req: Request) {
  return handle(async () => {
    const t = await requireUser(req)
    await requireStudioBadge(t)
    const lib = await loadLibrary(adminDb())
    const q = new URL(req.url).searchParams.get('q') ?? ''
    return { total: lib.songs.length, updated: lib.updated, results: q.trim().length >= 2 ? searchSongs(lib.songs, q) : [] }
  })
}

export async function POST(req: Request) {
  return handle(async () => {
    const t = await requireUser(req)
    await requireStudioBadge(t)
    const b = await readJson(req)
    const wishes = parseWishes(str(b.text, 4000))
    if (!wishes.length) throw new HttpError(400, 'Type at least one song.')
    const db = adminDb()
    await assertClean(db, wishes.map(w => w.text).join('\n'))
    const dayAgo = Date.now() - 24 * 3600_000
    const all = await db.collection('studioSongWishes').where('uid', '==', t.uid).get() // by one person only; the day is filtered here so no extra index is needed
    const mine = { docs: all.docs.filter(d => (d.get('at') as Timestamp).toMillis() > dayAgo) }
    if (mine.docs.length + wishes.length > 100) throw new HttpError(429, 'That is a lot of songs for one day. Add the rest tomorrow.')
    const lib = await loadLibrary(db)
    const have = new Set(mine.docs.map(d => String(d.get('text')).toLowerCase()))
    const name = await firstNameOf(db, t.uid, 'Member')
    const bookingId = str(b.bookingId, 64).replace(/\//g, '')
    const added: string[] = [], already: string[] = []
    const batch = db.batch()
    for (const w of wishes) {
      if (inLibrary(lib.songs, w)) { already.push(w.text); continue }
      if (have.has(w.text.toLowerCase())) { added.push(w.text); continue }
      batch.set(db.collection('studioSongWishes').doc(), { uid: t.uid, name, text: w.text, artist: w.artist, title: w.title, bookingId, status: 'new', at: Timestamp.now() })
      added.push(w.text)
    }
    await batch.commit()
    return { added, already }
  })
}
