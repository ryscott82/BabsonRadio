import type { Metadata } from 'next'
import { adminDb } from '@/lib/server/admin'
import { toEpisode } from '@/lib/server/episodes'
import { episodePreview } from '@/lib/episodePlayer'
import { idFromSegments } from '@/lib/episodeLink'
import { resolveEpisodeId } from '@/lib/server/episodeId'
import EpisodeRoom from '@/components/EpisodeRoom'
import { roomShows } from '@/components/room/roomShows'
import { getShows } from '@/lib/firestore'

// One episode, with an address that can be shared: babsonradio.com/episode/<show>/<episode>/<short id> (lib/episodeLink.ts); /episode/<id> still works. The page itself loads the episode in the browser, so a private
// one still asks for a sign-in. Every episode's link preview shows its name and picture; only a PUBLIC one adds its description.
export const dynamic = 'force-dynamic'
interface Props { params: Promise<{ parts: string[] }>; searchParams: Promise<{ t?: string | string[] }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const raw = idFromSegments((await params).parts)
  const plain: Metadata = { title: 'Episode — Babson Radio' }
  try {
    const id = await resolveEpisodeId(adminDb(), raw)
    if (!id) return plain
    const snap = await adminDb().collection('episodes').doc(id).get()
    if (!snap.exists) return plain
    const e = toEpisode(snap.id, snap.data()!)
    const showId = String(snap.get('showId') ?? '')
    const showArt = e.thumbnailURL || !showId ? '' : String((await adminDb().collection('shows').doc(showId).get()).get('artworkURL') ?? '')
    const p = episodePreview(e, showArt)
    return {
      title: `${p.title} — Babson Radio`, description: p.description,
      openGraph: { title: p.title, description: p.description, type: 'article', siteName: 'Babson Radio', images: [p.image] },
      twitter: { card: e.thumbnailURL || showArt ? 'summary_large_image' : 'summary', title: p.title, description: p.description, images: [p.image] },
    }
  } catch { return plain }
}

export default async function EpisodePage({ params, searchParams }: Props) {
  const raw = idFromSegments((await params).parts)
  const id = (await resolveEpisodeId(adminDb(), raw).catch(() => '')) || raw
  const t = (await searchParams).t
  const shows = await getShows()
  return <EpisodeRoom id={id} t={Array.isArray(t) ? t[0] : t ?? ''} shows={roomShows(shows)} />
}
