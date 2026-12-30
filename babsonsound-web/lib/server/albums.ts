import 'server-only'
import { readFile, stat } from 'node:fs/promises'
import path from 'node:path'
import { Timestamp, type Firestore } from 'firebase-admin/firestore'
import { findAlbum, itunesToInfo, mergeInfo, parseCreditsFile, albumKey, albumKeyLoose, plainAlbum, type AlbumInfo } from '../albumInfo'

// Albums: the credits in data/album-credits.json, plus what iTunes knows (covers, track lengths). The first time anyone opens an album its full
// info is saved in albumInfo/{key}, so everyone after gets it at once (the sleeve, the Albums tab and the records on the shelves).

const FILE = path.join(process.cwd(), 'data', 'album-credits.json')
let credits: { at: number; map: Map<string, AlbumInfo> } | null = null
export async function creditsMap() {
  try {
    const m = (await stat(FILE)).mtimeMs
    if (!credits || credits.at !== m) credits = { at: m, map: parseCreditsFile(await readFile(FILE, 'utf8')) }
  } catch { credits = { at: 0, map: new Map() } }
  return credits.map
}

async function jget(url: string): Promise<unknown> {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 6000)
  try { const r = await fetch(url, { signal: ctl.signal }); return r.ok ? await r.json() : null } catch { return null } finally { clearTimeout(t) }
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

/** Firestore ids can't hold "/". */
export const infoDocId = (key: string) => key.replace(/\//g, ' ').slice(0, 300) || '_'
const saved = (db: Firestore) => db.collection('albumInfo')
const RETRY_MISS_MS = 7 * 86_400_000 // an album iTunes didn't know is asked again after a week

/** One album, from the saved copy when there is one; otherwise looked up, then saved for everyone. */
export async function albumInfo(db: Firestore, artist: string, album: string, title = ''): Promise<AlbumInfo | null> {
  const key = albumKey(artist, album)
  const own = findAlbum(await creditsMap(), artist, album)
  const ref = saved(db).doc(infoDocId(key))
  const doc = await ref.get().catch(() => null)
  if (doc?.exists) {
    const at = (doc.get('at') as Timestamp | undefined)?.toMillis?.() ?? 0
    const info = doc.get('info') as AlbumInfo | null
    if (info || Date.now() - at < RETRY_MISS_MS) return mergeInfo(info, own) // the credits file wins for credits, so edits to it show at once
  }
  const apple = await fromItunes(artist, album, title)
  const info = mergeInfo(apple, own)
  await ref.set({ info: apple ?? null, artist, album, at: Timestamp.now() }).catch(() => {})
  return info
}

/** Saved covers for many albums at once (missing ones are left out). */
export async function savedArt(db: Firestore, keys: string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>()
  for (let i = 0; i < keys.length; i += 100) {
    const docs = await db.getAll(...keys.slice(i, i + 100).map(k => saved(db).doc(infoDocId(k))), { fieldMask: ['info.art'] }).catch(() => [])
    docs.forEach((d, j) => { const a = d.exists ? String((d.get('info') as { art?: string } | null)?.art ?? '') : ''; if (a) out.set(keys[i + j], a) })
  }
  return out
}

/** Once a day (the autoschedule cron): look up covers and track lengths for albums nobody has opened yet, within a time budget. */
export async function fillAlbumInfo(db: Firestore, budgetMs = 20_000, max = 80): Promise<{ looked: number; found: number }> {
  const start = Date.now()
  const all = [...(await creditsMap()).values()]
  const have = await savedArt(db, all.map(a => albumKey(a.artist, a.album)))
  let looked = 0, found = 0
  for (const a of all) {
    if (looked >= max || Date.now() - start > budgetMs) break
    const key = albumKey(a.artist, a.album)
    if (have.has(key)) continue
    const doc = await saved(db).doc(infoDocId(key)).get()
    const at = (doc.get('at') as Timestamp | undefined)?.toMillis?.() ?? 0
    if (doc.exists && Date.now() - at < RETRY_MISS_MS) continue // asked lately and iTunes had nothing
    looked++
    if ((await albumInfo(db, a.artist, a.album))?.art) found++
  }
  return { looked, found }
}
