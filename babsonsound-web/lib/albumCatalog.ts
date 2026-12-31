// The station's album catalog: every album in the AzuraCast music library (artist + album), saved in Firestore ops/albumCatalog by the
// Mac script (scripts/fill-album-art.mjs). The Albums tab and the shelf covers use it together with data/album-credits.json.
import { albumKey } from './albumInfo.ts'

export interface CatalogAlbum { artist: string; album: string; year: string }

/** Firestore place of the catalog (one document; about 100 bytes an album, so thousands fit). */
export const catalogDoc = { collection: 'ops', id: 'albumCatalog' }

const JUNK = /^(unknown|untitled|various|n\/?a|none|single|-+)$/i
const clean = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '')

/** The distinct albums in a list of AzuraCast media files (fields artist, album, and optionally year). Files with no album are left out;
 *  an album the files spell slightly differently ("Deluxe" notes aside, case, accents) is counted once. */
export function catalogFromFiles(files: unknown[]): CatalogAlbum[] {
  const out = new Map<string, CatalogAlbum>()
  for (const f of files) {
    if (!f || typeof f !== 'object') continue
    const o = f as Record<string, unknown>
    const artist = clean(o.artist, 120), album = clean(o.album, 200)
    if (!artist || !album || JUNK.test(album) || JUNK.test(artist)) continue
    const key = albumKey(artist, album)
    if (key.endsWith('|') || key.startsWith('|')) continue
    if (!out.has(key)) out.set(key, { artist, album, year: clean(o.year, 8) })
  }
  return [...out.values()].sort((a, b) => a.artist.localeCompare(b.artist) || a.album.localeCompare(b.album))
}

/** Credits-file albums first (they carry credits), then the catalog, each album once. */
export function mergeCatalog(credits: CatalogAlbum[], catalog: CatalogAlbum[]): CatalogAlbum[] {
  const seen = new Set<string>(), out: CatalogAlbum[] = []
  for (const a of [...credits, ...catalog]) { const k = albumKey(a.artist, a.album); if (!seen.has(k)) { seen.add(k); out.push(a) } }
  return out
}
