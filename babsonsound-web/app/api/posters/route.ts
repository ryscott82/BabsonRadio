import { adminDb } from '@/lib/server/admin'
import { handle } from '@/lib/server/http'
import { visibleStationPosters, type StationPoster } from '@/lib/stationPosters'

export const runtime = 'nodejs'

// The posters Babson Sound's E-board published for the top left shelf of the home page. Anyone can read them. Small, so the edge keeps it a few minutes.
export async function GET() {
  return handle(async () => {
    const snap = await adminDb().collection('stationPosters').where('active', '==', true).get()
    const all: StationPoster[] = snap.docs.map(d => ({
      id: d.id, title: String(d.get('title') ?? ''), imageUrl: String(d.get('imageUrl') ?? ''), ar: Number(d.get('ar')) || 1.25,
      createdAt: Number(d.get('createdAt')) || 0, expiresAt: Number(d.get('expiresAt')) || 0, active: d.get('active') === true,
    }))
    return { posters: visibleStationPosters(all) }
  }, { 'Cache-Control': 'public, s-maxage=120, stale-while-revalidate=600' })
}
