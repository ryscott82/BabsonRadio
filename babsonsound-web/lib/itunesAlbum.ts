// The iTunes lookup for one album (cover, track list, lengths, year, genre). Free and keyless. Shared by the site (lib/server/albums.ts)
// and the Mac script that fills the whole catalog (scripts/fill-album-art.mjs), so both find the same album the same way.
import { itunesToInfo, albumKey, albumKeyLoose, plainAlbum, type AlbumInfo } from './albumInfo.ts'

/** iTunes said slow down (only thrown when the Mac script set a pace). */
export class ItunesBusy extends Error { constructor() { super('iTunes is rate limiting') } }

/** Set by the Mac script to space its calls (iTunes allows about 20 a minute); the site leaves it alone. */
export const itunesPace: { waitMs: number; last: number; calls: number } = { waitMs: 0, last: 0, calls: 0 }

async function jget(url: string): Promise<unknown> {
  if (itunesPace.waitMs) { const w = itunesPace.last + itunesPace.waitMs - Date.now(); if (w > 0) await new Promise(r => setTimeout(r, w)); itunesPace.last = Date.now() }
  itunesPace.calls++
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 6000)
  try {
    const r = await fetch(url, { signal: ctl.signal })
    if ((r.status === 403 || r.status === 429) && itunesPace.waitMs) throw new ItunesBusy() // the Mac script backs off and asks again
    return r.ok ? await r.json() : null
  } catch (e) { if (e instanceof ItunesBusy) throw e; return null } finally { clearTimeout(t) }
}

export async function fromItunes(artist: string, album: string, title: string): Promise<AlbumInfo | null> {
  const want = albumKeyLoose(artist, album)
  const wantTitle = albumKey('', plainAlbum(album))
  // Edition notes ("- EP") confuse iTunes search, so it is asked with the plain name, first with the artist, then without.
  for (const term of [`${artist} ${plainAlbum(album)}`, plainAlbum(album)]) {
    const found = await jget(`https://itunes.apple.com/search?entity=album&limit=8&country=US&term=${encodeURIComponent(term)}`) as { results?: Record<string, unknown>[] } | null
    const list = found?.results ?? []
    const pick = list.find(r => albumKeyLoose(String(r.artistName ?? ''), String(r.collectionName ?? '')) === want)
      ?? list.find(r => albumKey('', plainAlbum(String(r.collectionName ?? ''))) === wantTitle && albumKey(String(r.artistName ?? ''), '').startsWith(albumKey(artist, '').split('|')[0].slice(0, 6)))
    if (!pick || typeof pick.collectionId !== 'number') continue
    const rows = await jget(`https://itunes.apple.com/lookup?entity=song&country=US&id=${pick.collectionId}`) as { results?: unknown[] } | null
    const info = itunesToInfo(rows?.results ?? [], artist, album)
    if (info) return info
  }
  // Some albums are not found by name; the song that is playing leads to its album.
  if (title) {
    const found = await jget(`https://itunes.apple.com/search?entity=song&limit=10&country=US&term=${encodeURIComponent(`${artist} ${title}`)}`) as { results?: Record<string, unknown>[] } | null
    const a0 = albumKey(artist, '').split('|')[0]
    const songs = (found?.results ?? []).filter(r => typeof r.collectionId === 'number' && albumKey(String(r.artistName ?? ''), '').split('|')[0].includes(a0.slice(0, 6)))
    const pick = songs.find(r => albumKeyLoose(String(r.artistName ?? ''), String(r.collectionName ?? '')) === want) ?? songs[0]
    if (pick) {
      const rows = await jget(`https://itunes.apple.com/lookup?entity=song&country=US&id=${pick.collectionId}`) as { results?: unknown[] } | null
      return itunesToInfo(rows?.results ?? [], artist, album)
    }
  }
  return null
}

