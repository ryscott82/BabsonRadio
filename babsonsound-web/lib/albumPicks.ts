// The Library's Albums tab and the records on the shelves (Ryan, Dec 28): albums from the station's music to learn more about. They can't be
// played on demand; opening one shows its sleeve (tracks and credits). Pure, so the order is tested.
import { albumKey } from './albumInfo.ts'

export interface AlbumCard { key: string; artist: string; album: string; year: string; art: string; why: 'liked' | 'artist' | 'station' }

/** A number from a string, for a shuffle that stays the same all day for everyone. */
function hash(s: string): number { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) } return h >>> 0 }
export const dayKey = (now: number) => new Date(now - 5 * 3_600_000).toISOString().slice(0, 10) // the station day, Eastern-ish

const artistOf = (a: string) => albumKey(a, '').split('|')[0]

/**
 * Albums by artists you rated 4 or 5 stars come first ("Because you liked ..."), then the rest in today's shuffle.
 * `liked` maps an artist (any spelling) to how much you liked them.
 */
export function pickAlbums(all: Omit<AlbumCard, 'why'>[], liked: Map<string, number>, day: string): AlbumCard[] {
  const likes = new Map<string, number>()
  for (const [a, n] of liked) likes.set(artistOf(a), (likes.get(artistOf(a)) ?? 0) + n)
  return all.map(a => ({ a, score: likes.get(artistOf(a.artist)) ?? 0, r: hash(`${day}|${a.key}`) }))
    .sort((x, y) => y.score - x.score || Number(!!y.a.art) - Number(!!x.a.art) || x.r - y.r) // albums with a cover before bare ones
    .map(({ a, score }) => ({ ...a, why: score > 0 ? 'liked' as const : 'station' as const }))
}

/** Albums for the shelves: covers only (a blank sleeve never shows), a fresh set each day. */
export function shelfAlbums(all: AlbumCard[], n: number, day: string): AlbumCard[] {
  return all.filter(a => a.art).sort((x, y) => hash(`${day}~${x.key}`) - hash(`${day}~${y.key}`)).slice(0, n)
}
