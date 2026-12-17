import 'server-only'
import { FieldValue, type Firestore } from 'firebase-admin/firestore'
import { cleanLibrary, type LibSong } from '../studioSongs'

// The booth PC's music list, kept in Firestore so members can search it from the Studio page (studioLibrary/s0, s1, ... plus studioLibrary/meta).
// The studio PC sends it after a scan (POST /api/worker/library-list). Shards of 4,000 songs stay well under the 1 MB document limit.
const PER = 4000, TTL = 10 * 60_000
let cache: { at: number; songs: LibSong[]; updated: number } | null = null

export async function loadLibrary(db: Firestore): Promise<{ songs: LibSong[]; updated: number }> {
  if (cache && Date.now() - cache.at < TTL) return cache
  const meta = await db.collection('studioLibrary').doc('meta').get()
  const n = Number(meta.get('shards')) || 0
  const docs = await Promise.all(Array.from({ length: n }, (_, i) => db.collection('studioLibrary').doc('s' + i).get()))
  const songs = docs.flatMap(d => (d.get('songs') as LibSong[] | undefined) ?? [])
  cache = { at: Date.now(), songs, updated: Number(meta.get('updated')) || 0 }
  return cache
}

/** Replace the whole list. Returns how many songs were kept. */
export async function saveLibrary(db: Firestore, raw: unknown): Promise<number> {
  const songs = cleanLibrary(raw)
  const prev = Number((await db.collection('studioLibrary').doc('meta').get()).get('shards')) || 0
  const shards = Math.ceil(songs.length / PER)
  for (let i = 0; i < shards; i++) await db.collection('studioLibrary').doc('s' + i).set({ songs: songs.slice(i * PER, (i + 1) * PER) })
  for (let i = shards; i < prev; i++) await db.collection('studioLibrary').doc('s' + i).delete()
  await db.collection('studioLibrary').doc('meta').set({ shards, total: songs.length, updated: Date.now(), at: FieldValue.serverTimestamp() })
  cache = null
  return songs.length
}
