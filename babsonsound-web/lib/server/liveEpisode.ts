import 'server-only'
import { Timestamp, type Firestore } from 'firebase-admin/firestore'
import { az, azuraConfigured, station } from './azuracast'
import { azFindMedia, azPlaylistList, azSetPlaylists } from './azuraMedia'
import { liveEpisodeDoc, type LiveShowInfo } from '../recordingsCore'
import { buildTimeline, defaultMode, readTimeline, recordingStart } from '../trackLog'
import { timelineRows } from './booth'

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
  await epRef.set({ ...doc, ...(timeline ? { timeline } : {}), publishedAt: at })
  // A live show is done once it is in the library; a recorded show may still be waiting for its slot on the air, so its status stays.
  await rec.ref.update(isLive ? { status: 'aired', episodeId: recId } : { episodeId: recId })
  return 'published'
}
