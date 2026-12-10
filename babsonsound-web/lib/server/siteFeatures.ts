import 'server-only'
import type { Firestore } from 'firebase-admin/firestore'
import { adminDb } from './admin'
import { rssFeedOn } from '../siteFeatures'

// Reads the developer switches (config/siteFeatures, see lib/siteFeatures.ts). Kept for 30 seconds so a busy feed does not read Firestore every time.
export const SITE_FEATURES_DOC = ['config', 'siteFeatures'] as const

let memo: { at: number; rss: boolean } | null = null
export const resetSiteFeatures = () => { memo = null }

/** Is the RSS feed switched on? Any read problem counts as off. */
export async function rssEnabled(db?: Firestore, now = Date.now()): Promise<boolean> {
  if (memo && now - memo.at < 30_000) return memo.rss
  let rss = false
  try { rss = rssFeedOn((await (db ?? adminDb()).collection(SITE_FEATURES_DOC[0]).doc(SITE_FEATURES_DOC[1]).get()).data()) } catch { /* off */ }
  memo = { at: now, rss }
  return rss
}
