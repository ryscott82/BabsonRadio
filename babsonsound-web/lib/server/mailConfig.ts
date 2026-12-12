import 'server-only'
import type { Firestore } from 'firebase-admin/firestore'
import { adminDb } from './admin'
import type { Override } from '../mailTemplates'

// Staff edits to the email templates: mailTemplates/{templateKey} = { enabled?, subject?, headline?, body?, buttonLabel?, updatedAt, updatedBy }.
// A missing document, or a missing field, means "use the default" (lib/mailTemplateDefs.ts). Described in EMAIL_TEMPLATES_FIRESTORE.md.
// Read as one small collection read and kept for 60 seconds, so sending mail does not cost a Firestore read each time.
const TTL = 60_000
let memo: { at: number; map: Map<string, Override> } | null = null
export const resetMailConfig = () => { memo = null }

export async function loadOverrides(db: Firestore = adminDb(), now = Date.now()): Promise<Map<string, Override>> {
  if (memo && now - memo.at < TTL) return memo.map
  const map = new Map<string, Override>()
  try {
    const snap = await db.collection('mailTemplates').get()
    for (const d of snap.docs) {
      const o: Override = {}
      if (typeof d.get('enabled') === 'boolean') o.enabled = d.get('enabled')
      for (const f of ['subject', 'headline', 'body', 'buttonLabel'] as const) if (typeof d.get(f) === 'string' && d.get(f)) o[f] = d.get(f)
      map.set(d.id, o)
    }
  } catch (e) { console.error('[mail config]', e) } // unreadable: defaults, so mail still goes out
  memo = { at: now, map }
  return map
}
