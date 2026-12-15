import { readFile, stat } from 'node:fs/promises'
import path from 'node:path'
import { findAlbum, itunesToInfo, mergeInfo, parseCreditsFile, albumKey, albumKeyLoose, type AlbumInfo } from '@/lib/albumInfo'

export const runtime = 'nodejs'

// The album behind the cover: GET /api/album?artist=...&album=... gives the track list, Apple Music and Spotify links, facts and credits.
// Credits and (when it has them) the track list come from data/album-credits.json in the repo. Anything it lacks is looked up once on iTunes and kept in memory.
// The edge keeps each answer a day, so a crowd opening the same album costs one lookup.
const FILE = path.join(process.cwd(), 'data', 'album-credits.json')
let credits: { at: number; map: Map<string, AlbumInfo> } | null = null
async function creditsMap() {
  try {
    const m = (await stat(FILE)).mtimeMs
    if (!credits || credits.at !== m) credits = { at: m, map: parseCreditsFile(await readFile(FILE, 'utf8')) }
  } catch { credits = { at: 0, map: new Map() } }
  return credits.map
}

const cache = new Map<string, { at: number; info: AlbumInfo | null }>()
const TTL = 6 * 3600_000

async function jget(url: string): Promise<unknown> {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 6000)
  try { const r = await fetch(url, { signal: ctl.signal }); return r.ok ? await r.json() : null } catch { return null } finally { clearTimeout(t) }
}

async function fromItunes(artist: string, album: string): Promise<AlbumInfo | null> {
  const found = await jget(`https://itunes.apple.com/search?entity=album&limit=6&country=US&term=${encodeURIComponent(`${artist} ${album}`)}`) as { results?: Record<string, unknown>[] } | null
  const want = albumKeyLoose(artist, album)
  const pick = (found?.results ?? []).find(r => albumKeyLoose(String(r.artistName ?? ''), String(r.collectionName ?? '')) === want)
    ?? (found?.results ?? []).find(r => albumKey('', String(r.collectionName ?? '')) === albumKey('', album))
  if (!pick || typeof pick.collectionId !== 'number') return null
  const rows = await jget(`https://itunes.apple.com/lookup?entity=song&country=US&id=${pick.collectionId}`) as { results?: unknown[] } | null
  return itunesToInfo(rows?.results ?? [], artist, album)
}

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams
  const artist = (q.get('artist') ?? '').trim().slice(0, 120), album = (q.get('album') ?? '').trim().slice(0, 200)
  if (!album) return Response.json({ info: null }, { status: 400 })
  const key = albumKey(artist, album)
  const hit = cache.get(key)
  if (hit && Date.now() - hit.at < TTL) return Response.json({ info: hit.info }, { headers: { 'Cache-Control': 'public, s-maxage=86400, stale-while-revalidate=86400' } })
  const own = findAlbum(await creditsMap(), artist, album)
  // The credits file already has a full track list for some albums; otherwise ask iTunes.
  const apple = own && own.tracks.length && own.appleMusic ? null : await fromItunes(artist, album)
  const info = mergeInfo(apple, own)
  if (cache.size > 500) cache.clear()
  cache.set(key, { at: Date.now(), info })
  return Response.json({ info }, { headers: { 'Cache-Control': info ? 'public, s-maxage=86400, stale-while-revalidate=86400' : 'public, s-maxage=600' } })
}
