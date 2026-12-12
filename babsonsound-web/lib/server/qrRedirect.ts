import 'server-only'
import type { Firestore } from 'firebase-admin/firestore'

// config/qrRedirect, kept for 15 seconds so a busy poster night does not read Firestore on every scan.
let memo: { at: number; doc: Record<string, unknown> | null } | null = null
const TTL = 15_000
export const resetQrMemo = () => { memo = null }
export async function qrDoc(db: Firestore): Promise<Record<string, unknown> | null> {
  if (!memo || Date.now() - memo.at > TTL) memo = { at: Date.now(), doc: (await db.collection('config').doc('qrRedirect').get()).data() ?? null }
  return memo.doc
}
