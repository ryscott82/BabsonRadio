import 'server-only'
import type { Firestore } from 'firebase-admin/firestore'
import { ownerEmails } from './access'

/** Emails of everyone who should hear about the station's own health: the owners (OWNER_EMAILS) and every admin account. */
export async function alertRecipients(db: Firestore): Promise<string[]> {
  const out = new Set(ownerEmails())
  try {
    const snap = await db.collection('users').where('level', '==', 'admin').select('email').get()
    for (const d of snap.docs) { const e = String(d.get('email') ?? '').trim().toLowerCase(); if (e) out.add(e) }
  } catch (e) { console.error('[alert recipients] admins', e) }
  return [...out]
}
