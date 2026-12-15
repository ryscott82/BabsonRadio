import 'server-only'
import type { Firestore } from 'firebase-admin/firestore'
import { adminDb } from './admin'
import { buildAppConfig, type AppConfigReply } from '../appConfig'

// Reads config/appConfig for GET /api/app/config. Kept for 30 seconds so a crowd of phones costs about one Firestore read per refresh.
export const APP_DOC = ['config', 'appConfig'] as const

let memo: { at: number; reply: AppConfigReply } | null = null
export const resetAppConfig = () => { memo = null }

export async function loadAppConfig(db?: Firestore, now = Date.now()): Promise<AppConfigReply> {
  if (memo && now - memo.at < 30_000) return memo.reply
  let doc: unknown = {}
  try { doc = (await (db ?? adminDb()).collection(APP_DOC[0]).doc(APP_DOC[1]).get()).data() ?? {} } catch { /* defaults */ }
  const reply = buildAppConfig(doc)
  memo = { at: now, reply }
  return reply
}
