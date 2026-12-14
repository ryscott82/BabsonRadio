import 'server-only'
import type { Firestore } from 'firebase-admin/firestore'
import { buildSnapshot } from '../backupSnapshot'
import { buildScheduleFeed } from './scheduleFeed'
import { loadConfig } from './autoschedule'
import { soundEvents } from './soundEvents'
import { getAnnouncement } from './announcement'

// Saves the backup site's snapshot to backupSnapshot/current (public read in firestore.rules, server-only write). Run by the daily cron.
export async function writeBackupSnapshot(db: Firestore, now = Date.now()): Promise<{ shows: number; events: number }> {
  const [feed, cfg, events, ann] = await Promise.all([
    buildScheduleFeed(db, { days: 14, showStudentHosts: false, now }),
    loadConfig(db),
    soundEvents(db, now).catch(() => []),
    getAnnouncement(db, now).catch(() => null),
  ])
  const snap = buildSnapshot({ now, timezone: cfg.timezone, schedule: feed, events, announcement: ann })
  await db.collection('backupSnapshot').doc('current').set({ json: JSON.stringify(snap), generatedAt: now })
  return { shows: snap.schedule.length, events: snap.events.length }
}
