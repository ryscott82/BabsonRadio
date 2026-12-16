import 'server-only'
import { Timestamp, type Firestore } from 'firebase-admin/firestore'
import { activePlaylists, canPlayAt, clipInterval, isCleanTime } from '../autoschedule'
import { loadConfig, rebuildAutoSchedule } from './autoschedule'
import { azSkip, syncToAzuraCast } from './azuracast'
import { applyOverride } from './votes'
import { buildScheduleFeed } from './scheduleFeed'

// An Admin switches the station to one playlist right now. It is an "override" block in autoBlocks (never rebuilt away), pushed to AzuraCast
// at once whether or not the usual sync is on, followed by a skip so the new playlist starts instead of the song that was playing.

export interface ForceState { label: string; until: number }

/** The forced playlist that is on right now, or null. */
export async function currentForce(db: Firestore, now = Date.now()): Promise<ForceState | null> {
  const snap = await db.collection('autoBlocks').where('ruleId', '==', 'override').get()
  let best: ForceState | null = null
  for (const d of snap.docs) {
    const s = d.get('startAt').toMillis() as number, e = d.get('endAt').toMillis() as number
    if (s <= now && e > now && (!best || e > best.until)) best = { label: d.get('label') as string, until: e }
  }
  return best
}

async function skipNote(): Promise<string> {
  try { await azSkip(); return '' } catch (e) { return `The playlist is set, but skipping the song failed (${e instanceof Error ? e.message.slice(0, 120) : 'unknown'}). It starts after the current song.` }
}

/** Put `playlist` on air now for `minutes`. Throws an Error with a plain sentence when it cannot. Returns a note when something minor went wrong. */
export async function forcePlaylist(db: Firestore, playlist: string, minutes: number, now = Date.now()): Promise<{ label: string; until: number; note: string }> {
  const cfg = await loadConfig(db)
  const label = activePlaylists(cfg).find(a => a.trim().toLowerCase() === playlist.trim().toLowerCase())
  if (!label) throw new Error('That playlist is not on the Auto DJ list, or it is left out for now.')
  if (!canPlayAt(cfg, label, isCleanTime(cfg, now))) throw new Error(`${label} only has an explicit version, so it can only play from 8 PM to 6 AM.`)
  const start = Math.floor(now / 60_000) * 60_000
  const end = start + minutes * 60_000
  const real = (await buildScheduleFeed(db, { days: 2, showStudentHosts: false, now, includeAuto: false })).map(i => ({ startMs: i.startAt, endMs: i.endAt }))
  if (real.some(r => r.startMs <= now && r.endMs > now)) throw new Error('A booked show is on air right now. A forced playlist would not play over it.')
  if (!clipInterval({ startMs: start, endMs: end }, real, 5 * 60_000).length) throw new Error('A booked show covers that whole time.')
  await applyOverride(db, start, label, now, { endMs: end, ruleId: 'override', noSync: true })
  const sync = await syncToAzuraCast(db, cfg, now) // always, even when the usual sync is off: the switch is for right now
  if (sync.error) throw new Error(`The switch is saved, but AzuraCast did not take it: ${sync.error}`)
  return { label, until: end, note: await skipNote() }
}

/** Go back to the Auto DJ's own schedule: the forced block ends now, the rest is planned again and sent to AzuraCast. */
export async function clearForce(db: Firestore, now = Date.now()): Promise<{ note: string }> {
  const snap = await db.collection('autoBlocks').where('ruleId', '==', 'override').get()
  const batch = db.batch()
  for (const d of snap.docs) {
    const s = d.get('startAt').toMillis() as number, e = d.get('endAt').toMillis() as number
    if (e <= now) continue
    const cut = Math.floor(now / 60_000) * 60_000
    if (s >= cut) batch.delete(d.ref)
    else batch.update(d.ref, { endAt: Timestamp.fromMillis(cut) })
  }
  await batch.commit()
  await rebuildAutoSchedule(db, { now })
  const cfg = await loadConfig(db)
  const r = await syncToAzuraCast(db, cfg, now)
  if (r.error) throw new Error(r.error)
  return { note: await skipNote() }
}
