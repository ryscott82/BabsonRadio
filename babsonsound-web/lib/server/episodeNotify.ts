import 'server-only'
import { Timestamp, type Firestore } from 'firebase-admin/firestore'
import { adminAuth } from './admin'
import { mailConfigured, sendTemplate, handled } from './mailer'
import { episodeNoticeId } from '../recordingsCore'
import { episodePath } from '../episodeLink'

/**
 * Right after a show is first published as an episode, email each connected person (recorder, crew, hosts) a link to it.
 * One write per person per episode (episodeNotices/{episodeId}_{uid}, made with create()) claims the send, so a retry never mails twice.
 * Skips people with no verified email or who turned emails off. Never throws: publishing must not wait on, or fail because of, mail.
 * Only called when an episode is newly made, never by the backfill of old episodes.
 */
export async function notifyEpisodeReady(db: Firestore, episodeId: string, title: string, uids: string[], attach = false): Promise<number> {
  if (!mailConfigured()) return 0
  const results = await Promise.allSettled([...new Set(uids.filter(Boolean))].slice(0, 12).map(async uid => {
    const user = await adminAuth().getUser(uid).catch(() => null)
    if (!user?.email || !user.emailVerified) return false
    const prof = await db.collection('users').doc(uid).get()
    if (prof.get('unsubscribed') === true) return false
    const claim = db.collection('episodeNotices').doc(episodeNoticeId(episodeId, uid))
    try { await claim.create({ uid, episodeId, at: Timestamp.now() }) } catch { return false } // already sent
    const ok = handled(await sendTemplate('episodeReady', user.email, { show_title: title, episode_url: `https://babsonradio.com${episodePath({ id: episodeId, title })}`, attach }))
    if (!ok) await claim.delete().catch(() => {})
    return ok
  }))
  return results.filter(r => r.status === 'fulfilled' && r.value).length
}
