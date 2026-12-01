import type { Doc } from '@/lib/firestore'
import type { RoomShow } from './RoomShell'

/** Shows as plain objects for the room (Firestore timestamps can't go to the browser). Featured shows first, then by name. */
export function roomShows(docs: Doc[]): RoomShow[] {
  return docs
    .map(d => ({ id: d.id, slug: String(d.slug ?? ''), name: String(d.name ?? 'Show'), category: typeof d.category === 'string' ? d.category : '',
      artworkURL: typeof d.artworkURL === 'string' ? d.artworkURL : '', hostNames: Array.isArray(d.hostNames) ? d.hostNames.map(String) : [],
      totalEpisodes: Number(d.totalEpisodes ?? 0) || 0, description: typeof d.description === 'string' ? d.description : '', featured: d.isFeatured === true }))
    .filter(s => s.slug)
    .sort((a, b) => Number(b.featured) - Number(a.featured) || a.name.localeCompare(b.name))
    .map(({ featured: _f, ...s }) => s) // eslint-disable-line @typescript-eslint/no-unused-vars
}
