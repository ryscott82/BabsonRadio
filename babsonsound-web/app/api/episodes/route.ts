import { adminDb } from '@/lib/server/admin'
import { handle } from '@/lib/server/http'
import { requireLibrary } from '@/lib/server/guests'
import { recentEpisodes, toEpisode } from '@/lib/server/episodes'

export const runtime = 'nodejs'

// Episodes for browsing and search (students and developers only). ?q= filters by title, show or category.
// Also says which ones I have saved so the save buttons show the right state.
export async function GET(req: Request) {
  return handle(async () => {
    const t = await requireLibrary(req)
    const db = adminDb()
    // ?showId= : every episode of one show, students-only ones too (the show pages and the Library sheets ask this once signed in). Same access check as the rest.
    const showId = new URL(req.url).searchParams.get('showId') ?? ''
    if (showId) {
      if (!/^[A-Za-z0-9_-]{1,100}$/.test(showId)) return { items: [], savedIds: [] }
      const snap = await db.collection('episodes').where('showId', '==', showId).limit(200).get()
      return { items: snap.docs.map(d => toEpisode(d.id, d.data())).sort((a, b) => b.publishedAt - a.publishedAt), savedIds: [] }
    }
    const q = (new URL(req.url).searchParams.get('q') ?? '').trim().toLowerCase().slice(0, 80)
    const [all, saved] = await Promise.all([
      recentEpisodes(db, 200),
      db.collection('users').doc(t.uid).collection('saved').select().get(),
    ])
    const items = q ? all.filter(e => `${e.title} ${e.showName} ${e.category}`.toLowerCase().includes(q)) : all
    return { items, savedIds: saved.docs.map(d => d.id) }
  })
}
