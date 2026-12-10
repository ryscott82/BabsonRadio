import 'server-only'
import { FieldValue, Timestamp, type Firestore } from 'firebase-admin/firestore'
import { az, azuraConfigured, station } from './azuracast'
import { azFindMedia, azPlaylistList, azSetPlaylists } from './azuraMedia'
import { liveEpisodeDoc, liveShowDoc, type LiveShowInfo } from '../recordingsCore'
import { buildTimeline, defaultMode, readTimeline, recordingStart } from '../trackLog'
import { timelineRows } from './booth'
import { notifyEpisodeReady } from './episodeNotify'

// A live show the studio PC archived becomes an audio episode in the Babson Sound library, played straight from AzuraCast.
// The file goes into an "on-demand" playlist (named ARCHIVE_PLAYLIST) that is switched off for the radio, so it never airs; AzuraCast serves
// files in on-demand playlists to anyone with the link, which is what the library player uses. Needs "Enable on-demand streaming" on the
// station (AzuraCast: Station Profile > Edit Profile > Streaming).
export const ARCHIVE_PLAYLIST = process.env.ARCHIVE_PLAYLIST_NAME || 'Show archive'

async function archivePlaylistId(): Promise<number> {
  const hit = (await azPlaylistList()).find(p => p.name.toLowerCase() === ARCHIVE_PLAYLIST.toLowerCase())
  if (hit) return hit.id
  const made = await az<{ id: number }>(`/station/${station()}/playlists`, {
    method: 'POST',
    body: JSON.stringify({ name: ARCHIVE_PLAYLIST, is_enabled: false, type: 'default', source: 'songs', order: 'shuffle', weight: 1, include_in_requests: false, include_in_on_demand: true }),
  })
  return made.id
}

/** The id of the `shows` doc for a show slug, made if none exists (its id is the slug, so it is readable and never doubled). Null when the slug is empty. */
export async function ensureShow(db: Firestore, r: { name: string; slug: string; category: string; description: string; hostNames: string[] }): Promise<string | null> {
  if (!r.slug) return null
  const found = await db.collection('shows').where('slug', '==', r.slug).limit(1).get()
  if (!found.empty) return found.docs[0].id
  try {
    await db.collection('shows').doc(r.slug).create(liveShowDoc(r))
  } catch {
    // Someone made it a moment ago; use theirs.
  }
  return r.slug
}

/** Gives audio episodes made before shows were created (no showId) a show, and counts them. A few at a time; never throws. */
export async function backfillShowIds(db: Firestore, docs: { id: string; ref: FirebaseFirestore.DocumentReference; get: (f: string) => unknown }[], max = 5): Promise<number> {
  const todo = docs.filter(d => !d.get('showId') && !!d.get('audioPath') && !!d.get('showSlug')).slice(0, max)
  let done = 0
  for (const d of todo) {
    try {
      const hosts = d.get('contributors')
      const showId = await ensureShow(db, {
        name: String(d.get('showName') ?? d.get('title') ?? ''), slug: String(d.get('showSlug')), category: String(d.get('category') ?? ''),
        description: String(d.get('description') ?? ''), hostNames: Array.isArray(hosts) ? hosts.map(String) : [],
      })
      if (!showId) continue
      await d.ref.update({ showId })
      await db.collection('shows').doc(showId).update({ totalEpisodes: FieldValue.increment(1) })
      done++
    } catch (e) { console.error('[show backfill]', d.id, e) }
  }
  return done
}

/** Makes the library episode for a finished recording, live or "Record a show" (id = the recording's id, so calling it again changes nothing). It starts private (students only). */
export async function publishLiveEpisode(db: Firestore, recId: string, tries = 5): Promise<'published' | 'exists' | 'skipped'> {
  const rec = await db.collection('recordings').doc(recId).get()
  if (!rec.exists) return 'skipped'
  const isLive = rec.get('kind') === 'live'
  const epRef = db.collection('episodes').doc(recId)
  if ((await epRef.get()).exists) return 'exists'
  const path = String(rec.get('azuracastPath') ?? '')
  if (!path || !azuraConfigured()) throw new Error('AzuraCast is not set up on the site.')
  const media = await azFindMedia(path, tries)
  if (!media) throw new Error('The recording is not in AzuraCast yet.')
  const pl = await archivePlaylistId()
  await azSetPlaylists(media.id, [...new Set([...media.playlists.map(p => p.id).filter(Boolean), pl])])
  const live = rec.get('live') as LiveShowInfo
  const doc = liveEpisodeDoc({
    title: String(rec.get('title') ?? 'Live show'), uid: String(rec.get('uid') ?? ''), durationSec: Number(rec.get('durationSec') ?? 0),
    azuracastPath: path, mediaId: media.id, uniqueId: media.uniqueId, live: live ?? { hosts: [], description: '', category: '', rating: (rec.get('rating') as LiveShowInfo['rating']) ?? '', startedAt: 0, endedAt: 0 }, recordingId: recId, source: isLive ? 'live' : 'recording',
    crewUids: Array.isArray(rec.get('crewUids')) ? (rec.get('crewUids') as unknown[]).map(String) : [],
  })
  const at = Timestamp.fromMillis(live?.startedAt || rec.get('createdAt')?.toMillis?.() || Date.now())
  // What the booth played and which mode the show was in, on the recording's own clock, so the episode player can show it as it plays.
  let timeline: ReturnType<typeof readTimeline> = null
  const dur = Number(rec.get('durationSec') ?? 0)
  if (live?.startedAt && live.endedAt > live.startedAt) {
    const from = recordingStart(live.startedAt, live.endedAt, dur)
    const rows = await timelineRows(db, live.startedAt, live.endedAt + 5_000).catch(() => [])
    timeline = readTimeline(buildTimeline(rows, from, dur > 0 ? from + dur * 1000 : live.endedAt, defaultMode(live.category)))
  }
  // The Library shelves read the shows collection and find episodes by showId, so the show has to exist first.
  const showId = await ensureShow(db, { name: doc.showName, slug: doc.showSlug, category: doc.category, description: doc.description, hostNames: doc.contributors })
  await epRef.set({ ...doc, ...(showId ? { showId } : {}), ...(timeline ? { timeline } : {}), publishedAt: at })
  if (showId) await db.collection('shows').doc(showId).update({ totalEpisodes: FieldValue.increment(1) }).catch(() => {})
  // A live show is done once it is in the library; a recorded show may still be waiting for its slot on the air, so its status stays.
  await rec.ref.update(isLive ? { status: 'aired', episodeId: recId } : { episodeId: recId })
  // Tell the people connected to the show it is in the library (once each; never blocks or fails the publish).
  await notifyEpisodeReady(db, recId, doc.title, doc.hostUids, !isLive).catch(e => console.error('[episode mail]', e))
  return 'published'
}
