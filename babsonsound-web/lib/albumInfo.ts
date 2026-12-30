// Album info for the sleeve that opens when someone clicks the album cover (Ryan, Dec 15): track list, Apple Music and Spotify links, a few facts,
// and credits (producers, musicians...). Credits come from data/album-credits.json in the repo; the track list falls back to iTunes when an album is not in it.
import { shortTitle } from './shortTrack.ts'

export interface Credit { name: string; roles: string[] }
/** length in seconds, 0 when unknown. The credits file may also say who produced, wrote and played on a single track (shown when the track opens). */
export interface AlbumTrack { n: number; title: string; length: number; producers?: string[]; writers?: string[]; credits?: Credit[] }
export interface AlbumInfo {
  artist: string; album: string; year: string; genre: string; label: string
  art: string
  appleMusic: string; spotify: string
  tracks: AlbumTrack[]
  producers: string[]; musicians: Credit[]; writers: string[]; engineers: string[]
  source: string
}

/** The matching key for an artist and album: lowercase, no accents, only letters, digits and single spaces, joined with "|". */
export function albumKey(artist: string, album: string): string {
  const clean = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim()
  return `${clean(artist)}|${clean(album)}`
}

/** The same key with edition words dropped ("(Deluxe Edition)", "[Remastered]"), so a deluxe album still finds its plain entry. */
export function albumKeyLoose(artist: string, album: string): string {
  return albumKey(artist, plainAlbum(album))
}

/** The album name without edition notes: "(Deluxe)", "[Remastered]", "- EP", "- Single", "- Deluxe Edition". */
export function plainAlbum(album: string): string {
  return album.replace(/\s*[(\[][^)\]]*[)\]]/g, '').replace(/\s+[-–—]\s+(?:deluxe|remaster|expanded|special|anniversary|ep\b|single\b).*$/i, '').replace(/\s+ep$/i, '').trim() || album
}

const strs = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && !!x.trim()).map(x => x.trim()) : [])

function str(v: unknown, max = 300): string { return typeof v === 'string' ? v.trim().slice(0, max) : '' }

function creditsOf(v: unknown): Credit[] {
  return Array.isArray(v) ? v.flatMap(m => {
    if (!m || typeof m !== 'object') return []
    const r = m as Record<string, unknown>
    const name = str(r.name, 120)
    return name ? [{ name, roles: strs(r.roles) }] : []
  }) : []
}

/** Reads one entry of data/album-credits.json, whatever is missing from it (every part is optional). */
export function entryToInfo(e: unknown): AlbumInfo | null {
  if (!e || typeof e !== 'object') return null
  const o = e as Record<string, unknown>
  const album = str(o.album), artist = str(o.artist)
  if (!album && !artist) return null
  const tracks: AlbumTrack[] = Array.isArray(o.tracks) ? o.tracks.flatMap((t, i) => {
    if (!t || typeof t !== 'object') return []
    const r = t as Record<string, unknown>
    const title = str(r.title, 200)
    if (!title) return []
    const t0: AlbumTrack = { n: typeof r.n === 'number' ? r.n : i + 1, title, length: typeof r.length === 'number' && r.length > 0 ? Math.round(r.length) : 0 }
    const producers = strs(r.producers), writers = strs(r.writers), credits = creditsOf(r.musicians)
    if (producers.length) t0.producers = producers
    if (writers.length) t0.writers = writers
    if (credits.length) t0.credits = credits
    return [t0]
  }) : []
  const musicians = creditsOf(o.musicians)
  const safeUrl = (u: unknown) => { const s = str(u, 400); return /^https:\/\/(music\.apple\.com|itunes\.apple\.com|open\.spotify\.com)\//.test(s) ? s : '' }
  return { artist, album, year: str(o.year, 8), genre: str(o.genre, 60), label: str(o.label, 100), art: '', appleMusic: safeUrl(o.appleMusic), spotify: safeUrl(o.spotify), tracks,
    producers: strs(o.producers), musicians, writers: strs(o.writers), engineers: strs(o.engineers), source: str(o.source, 80) }
}

/** The whole credits file as a lookup by key. A broken or missing file gives an empty lookup, never an error. */
export function parseCreditsFile(raw: string): Map<string, AlbumInfo> {
  const out = new Map<string, AlbumInfo>()
  try {
    const j = JSON.parse(raw) as { albums?: unknown }
    for (const e of Array.isArray(j.albums) ? j.albums : []) {
      const info = entryToInfo(e)
      if (!info) continue
      const k = typeof (e as { key?: unknown }).key === 'string' ? String((e as { key: string }).key) : albumKey(info.artist, info.album)
      out.set(k, info)
      const loose = albumKeyLoose(info.artist, info.album)
      if (!out.has(loose)) out.set(loose, info)
    }
  } catch { /* an unreadable file just means no credits yet */ }
  return out
}

export function findAlbum(map: Map<string, AlbumInfo>, artist: string, album: string): AlbumInfo | null {
  return map.get(albumKey(artist, album)) ?? map.get(albumKeyLoose(artist, album)) ?? null
}

/** Builds an AlbumInfo from the iTunes lookup rows (one "collection" row, then the "track" rows). */
export function itunesToInfo(rows: unknown[], fallbackArtist: string, fallbackAlbum: string): AlbumInfo | null {
  const list = rows.filter((r): r is Record<string, unknown> => !!r && typeof r === 'object')
  const col = list.find(r => r.wrapperType === 'collection')
  if (!col) return null
  const tracks = list.filter(r => r.wrapperType === 'track' && r.kind === 'song')
    .sort((a, b) => (Number(a.discNumber) || 1) - (Number(b.discNumber) || 1) || (Number(a.trackNumber) || 0) - (Number(b.trackNumber) || 0))
    .map((t, i) => ({ n: i + 1, title: str(t.trackName, 200), length: Math.round((Number(t.trackTimeMillis) || 0) / 1000) }))
    .filter(t => t.title)
  const art = str(col.artworkUrl100, 300).replace(/100x100(bb)?\./, '600x600bb.')
  const apple = str(col.collectionViewUrl, 400)
  const artist = str(col.artistName, 120) || fallbackArtist, album = str(col.collectionName, 200) || fallbackAlbum
  return { artist, album, year: str(col.releaseDate, 10).slice(0, 4), genre: str(col.primaryGenreName, 60), label: '', art: /^https:\/\/[^/]*mzstatic\.com\//.test(art) ? art : '',
    appleMusic: /^https:\/\/(music|itunes)\.apple\.com\//.test(apple) ? apple : '',
    spotify: `https://open.spotify.com/search/${encodeURIComponent(`${artist} ${album}`)}`, tracks, producers: [], musicians: [], writers: [], engineers: [], source: 'iTunes' }
}

/** Does this track on the list play right now? Compared without brackets, feat. notes and punctuation. */
export function sameTrack(a: string, b: string): boolean {
  const n = (s: string) => shortTitle(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
  return !!n(a) && n(a) === n(b)
}

export function lengthText(sec: number): string {
  if (!sec || sec < 1) return ''
  return `${Math.floor(sec / 60)}:${String(Math.round(sec % 60)).padStart(2, '0')}`
}

/** Merges what the credits file knows over what iTunes gave (credits win where they have something). */
export function mergeInfo(base: AlbumInfo | null, credits: AlbumInfo | null): AlbumInfo | null {
  if (!base) return credits
  if (!credits) return base
  return { ...base, year: credits.year || base.year, genre: credits.genre || base.genre, label: credits.label || base.label,
    appleMusic: credits.appleMusic || base.appleMusic, spotify: credits.spotify || base.spotify,
    tracks: credits.tracks.length ? credits.tracks : base.tracks,
    producers: credits.producers, musicians: credits.musicians, writers: credits.writers, engineers: credits.engineers, source: credits.source || base.source }
}
