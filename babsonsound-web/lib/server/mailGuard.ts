import 'server-only'
import { FieldValue, Timestamp, type Firestore } from 'firebase-admin/firestore'
import { MAIL_LIMITS, alertsCrossed, counterKeys, decideSend, roomLeft, type MailCounts, type MailPriority } from '../mailGuard'

// The send guard's counters and queue (rules are in lib/mailGuard.ts). Server-only collections, closed to every client in firestore.rules:
//   mailCounters/d_{YYYY-MM-DD}   { sent, bulk, alerted: { day80: true } }       one per Eastern day
//   mailCounters/m_{YYYY-MM}      { sent, bulk, alerted: { month70, month90 } }  one per Eastern month
//   mailQueue/{auto}              a mail that was held back: { to, subject, text, html, priority, bulk, unsubscribeUrl, template, wait, queuedAt, tries }
// A counter is raised in a transaction BEFORE the mail is sent, and given back if Resend refuses it, so two servers can never both take
// the last slot of the day.

const dayRef = (db: Firestore, k: string) => db.collection('mailCounters').doc(`d_${k}`)
const monthRef = (db: Firestore, k: string) => db.collection('mailCounters').doc(`m_${k}`)

export type Reservation =
  | { ok: true; counts: MailCounts; crossed: { key: string; text: string }[] }
  | { ok: false; wait: 'tomorrow' | 'next-month'; why: string; counts: MailCounts }

/** Takes one slot for a mail of this priority, or says why not. */
export async function reserveMail(db: Firestore, priority: MailPriority, now = Date.now()): Promise<Reservation> {
  const k = counterKeys(now)
  return db.runTransaction(async tx => {
    const [d, m] = await Promise.all([tx.get(dayRef(db, k.day)), tx.get(monthRef(db, k.month))])
    const counts: MailCounts = { day: Number(d.get('sent') ?? 0), month: Number(m.get('sent') ?? 0), bulkDay: Number(d.get('bulk') ?? 0) }
    const v = decideSend(priority, counts)
    if (!v.ok) return { ok: false as const, wait: v.wait, why: v.why, counts }
    const after = { day: counts.day + 1, month: counts.month + 1 }
    const crossed = alertsCrossed(counts, after).filter(a => !(a.period === 'day' ? d : m).get(`alerted.${a.key}`))
    const bulk = priority === 'C' ? 1 : 0
    tx.set(dayRef(db, k.day), { sent: FieldValue.increment(1), bulk: FieldValue.increment(bulk), ...(crossed.some(a => a.period === 'day') ? { alerted: Object.fromEntries(crossed.filter(a => a.period === 'day').map(a => [a.key, true])) } : {}), updatedAt: Timestamp.now() }, { merge: true })
    tx.set(monthRef(db, k.month), { sent: FieldValue.increment(1), bulk: FieldValue.increment(bulk), ...(crossed.some(a => a.period === 'month') ? { alerted: Object.fromEntries(crossed.filter(a => a.period === 'month').map(a => [a.key, true])) } : {}), updatedAt: Timestamp.now() }, { merge: true })
    return { ok: true as const, counts: { day: after.day, month: after.month, bulkDay: counts.bulkDay + bulk }, crossed: crossed.map(a => ({ key: a.key, text: a.text })) }
  })
}

/** Gives a slot back when Resend refused the mail, so a failed send does not use up the day. */
export async function releaseMail(db: Firestore, priority: MailPriority, now = Date.now()): Promise<void> {
  const k = counterKeys(now)
  const bulk = priority === 'C' ? -1 : 0
  await Promise.all([
    dayRef(db, k.day).set({ sent: FieldValue.increment(-1), bulk: FieldValue.increment(bulk) }, { merge: true }),
    monthRef(db, k.month).set({ sent: FieldValue.increment(-1), bulk: FieldValue.increment(bulk) }, { merge: true }),
  ]).catch(e => console.error('[mail guard] release', e))
}

export interface QueuedMail {
  to: string; subject: string; text: string; html: string; priority: MailPriority
  bulk: boolean; unsubscribeUrl: string; template: string; wait: 'tomorrow' | 'next-month'
}

export async function enqueueMail(db: Firestore, m: QueuedMail): Promise<void> {
  await db.collection('mailQueue').add({ ...m, queuedAt: Timestamp.now(), tries: 0 })
}

/** Today's and this month's counts, the room left for each priority, and how many mails are waiting. For the Settings page. */
export async function mailStats(db: Firestore, now = Date.now()) {
  const k = counterKeys(now)
  const [d, m, q] = await Promise.all([dayRef(db, k.day).get(), monthRef(db, k.month).get(), db.collection('mailQueue').count().get()])
  const counts: MailCounts = { day: Number(d.get('sent') ?? 0), month: Number(m.get('sent') ?? 0), bulkDay: Number(d.get('bulk') ?? 0) }
  return {
    day: counts.day, month: counts.month, bulkToday: counts.bulkDay, queued: q.data().count,
    limits: MAIL_LIMITS, room: { A: roomLeft('A', counts), B: roomLeft('B', counts), C: roomLeft('C', counts) },
    dayKey: k.day, monthKey: k.month,
  }
}

/** Mails waiting, oldest first, grouped by priority so strikes and sign-in mail go first. */
export async function queuedMails(db: Firestore, limit = 60) {
  const snap = await db.collection('mailQueue').orderBy('queuedAt').limit(300).get()
  const rank = { A: 0, B: 1, C: 2 } as const
  return snap.docs.map(d => ({ id: d.id, ref: d.ref, data: d.data() as QueuedMail & { tries: number } }))
    .sort((a, b) => rank[a.data.priority] - rank[b.data.priority]).slice(0, limit)
}
