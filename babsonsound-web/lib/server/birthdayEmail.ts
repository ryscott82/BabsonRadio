import 'server-only'
import type { Firestore } from 'firebase-admin/firestore'
import { adminAuth } from './admin'
import { delivered, mailConfigured, sendTemplate } from './mailer'
import { unsubscribeToken } from '../unsubscribeToken'
import { SITE_URL } from '../links'

/** The current E-board's names, one per line, for the birthday email's sign-off. Stored level is `director`, shown as E-board. */
export async function eboardNames(db: Firestore): Promise<string> {
  const snap = await db.collection('users').where('level', '==', 'director').get()
  return snap.docs.map(d => [d.get('firstName'), d.get('lastName')].filter(Boolean).join(' ').trim()).filter(Boolean).sort().join('\n')
}

/**
 * The birthday email, once a morning with the birthday notification. Skips people who unsubscribed or have no verified email.
 * Birthday mail is priority C (list mail): the send guard may hold it back, and it is then sent later or dropped with the day. Never throws.
 */
export async function sendBirthdayEmails(db: Firestore, uids: string[]): Promise<{ sent: number }> {
  if (!mailConfigured() || !uids.length) return { sent: 0 }
  const names = await eboardNames(db)
  let sent = 0
  for (const uid of uids.slice(0, 40)) {
    const [user, prof] = await Promise.all([adminAuth().getUser(uid).catch(() => null), db.collection('users').doc(uid).get()])
    if (!user?.email || !user.emailVerified || prof.get('unsubscribed') === true) continue
    const tok = await unsubscribeToken(uid)
    const r = await sendTemplate('birthday', user.email, { first_name: String(prof.get('firstName') ?? ''), eboard_names: names },
      tok ? { unsubscribeUrl: `${SITE_URL}/unsubscribe?t=${encodeURIComponent(tok)}` } : {})
    if (delivered(r)) sent++
  }
  return { sent }
}
