import 'server-only'
import type { Firestore } from 'firebase-admin/firestore'
import { listUnsubscribeHeaders } from '../mailHeaders'
import { supportEmail } from '../contactEmail'
import { adminDb } from './admin'
import { alertRecipients } from './alertRecipients'
import { enqueueMail, queuedMails, releaseMail, reserveMail, mailStats } from './mailGuard'
import { loadOverrides } from './mailConfig'
import { TEMPLATE_BY_KEY } from '../mailTemplateDefs'
import { escapeHtml, renderTemplate, type Vars } from '../mailTemplates'
import type { MailPriority } from '../mailGuard'

// Email from babsonradio.com through Resend (https://resend.com). Set in Vercel:
//   RESEND_API_KEY   the key from your Resend dashboard
//   MAIL_FROM        optional, default "Babson Radio <hello@babsonradio.com>" (the domain must be verified in Resend)
//   MAIL_REPLY_TO    optional, where replies go
//
// EVERY email goes through sendTemplate(): it applies staff edits and the on/off switch (lib/mailTemplateDefs.ts, mailTemplates/{key}), then the
// send guard (lib/mailGuard.ts): at most 100 a day and 3,000 a month, with a reserve for strikes, sign-in mail and show decisions. A mail the
// guard holds back is queued and sent later (drainMailQueue, run every morning), never dropped.
export const mailConfigured = () => !!process.env.RESEND_API_KEY
export { escapeHtml }

/** 'sent' now, 'queued' to go out later, 'off' (turned off in Settings), 'unconfigured' (no Resend key) or 'failed'. */
export type MailResult = 'sent' | 'queued' | 'off' | 'unconfigured' | 'failed'
/** True when the person has the mail or will get it (sent or queued). */
export const delivered = (r: MailResult) => r === 'sent' || r === 'queued'
/** True when there is nothing left to retry: delivered, or the email is turned off in Settings (so a retry would only be turned off again). */
export const handled = (r: MailResult) => delivered(r) || r === 'off'

interface Outgoing { to: string; subject: string; text: string; html: string; priority: MailPriority; template: string; bulk: boolean; unsubscribeUrl: string }

/** The one place that talks to Resend. Does not count or check limits: use sendTemplate. */
async function resendSend(m: Outgoing): Promise<boolean> {
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: process.env.MAIL_FROM || 'Babson Radio <hello@babsonradio.com>',
        to: [m.to], subject: m.subject, text: m.text, html: m.html,
        ...(process.env.MAIL_REPLY_TO ? { reply_to: process.env.MAIL_REPLY_TO } : {}),
        ...(m.bulk || m.unsubscribeUrl ? { headers: listUnsubscribeHeaders({ mailto: supportEmail(), url: m.unsubscribeUrl || undefined }) } : {}),
      }),
      signal: AbortSignal.timeout(15_000),
    })
    if (!res.ok) console.error('[mail]', res.status, (await res.text().catch(() => '')).slice(0, 200))
    return res.ok
  } catch (e) {
    console.error('[mail]', e)
    return false
  }
}

/** Counts the mail against today and this month, sends it, or queues it when the guard says wait. Raises the owner alert when a line is crossed. */
async function deliver(m: Outgoing, db: Firestore): Promise<MailResult> {
  const r = await reserveMail(db, m.priority)
  if (!r.ok) {
    await enqueueMail(db, { ...m, wait: r.wait })
    console.warn('[mail] queued:', r.why, m.template)
    return 'queued'
  }
  if (!(await resendSend(m))) { await releaseMail(db, m.priority); return 'failed' }
  for (const c of r.crossed) {
    void warnOwners(db, c.text, r.counts).catch(e => console.error('[mail] warn owners', e))
  }
  return 'sent'
}

async function warnOwners(db: Firestore, text: string, counts: { day: number; month: number }) {
  const stats = await mailStats(db)
  for (const to of await alertRecipients(db)) {
    await sendTemplate('mailLimit', to, { text, day: counts.day, month: counts.month, queued: stats.queued }, {}, db)
  }
}

export interface SendOpts { unsubscribeUrl?: string }

/**
 * Sends one email by its template key (lib/mailTemplateDefs.ts). `values` fill the placeholders. For list mail pass `unsubscribeUrl`,
 * for reminders put `reminders_off_url` in the values.
 */
export async function sendTemplate(key: string, to: string, values: Vars, opts: SendOpts = {}, db: Firestore = adminDb()): Promise<MailResult> {
  const def = TEMPLATE_BY_KEY.get(key)
  if (!def) { console.error('[mail] unknown template', key); return 'failed' }
  if (!mailConfigured()) return 'unconfigured'
  const o = (await loadOverrides(db)).get(key)
  const on = def.locked ? true : (o?.enabled ?? def.defaultOn)
  if (!on) return 'off'
  // List mail always has an unsubscribe line: a one-click link when we have one, otherwise a reply to the station address.
  const unsub = opts.unsubscribeUrl || (def.footer === 'list' ? `mailto:${supportEmail()}?subject=unsubscribe` : '')
  const r = renderTemplate(def, { ...values, ...(unsub ? { unsubscribe_url: unsub } : {}) }, o)
  return deliver({ to, ...r, priority: def.priority, template: key, bulk: def.footer === 'list', unsubscribeUrl: opts.unsubscribeUrl ?? '' }, db)
}

/**
 * Sends mail that was held back, strikes and sign-in mail first, as far as today's limits allow. Run every morning (and safe to run any time).
 * Gives up on a mail only after eight failed tries, and says so in the log.
 */
export async function drainMailQueue(db: Firestore = adminDb(), budgetMs = 40_000): Promise<{ sent: number; left: number }> {
  if (!mailConfigured()) return { sent: 0, left: 0 }
  const started = Date.now()
  const blocked = new Set<MailPriority>()
  let sent = 0
  for (const q of await queuedMails(db, 100)) {
    if (Date.now() - started > budgetMs) break
    const m = q.data
    if (blocked.has(m.priority)) continue
    const r = await reserveMail(db, m.priority)
    if (!r.ok) { blocked.add(m.priority); continue }
    if (await resendSend({ ...m, template: m.template ?? '' })) { await q.ref.delete(); sent++ }
    else {
      await releaseMail(db, m.priority)
      if (m.tries + 1 >= 8) { console.error('[mail] giving up after 8 tries:', m.template, m.to); await q.ref.delete() }
      else await q.ref.update({ tries: m.tries + 1 })
    }
    await new Promise(r => setTimeout(r, 520)) // Resend allows two requests a second
  }
  const stats = await mailStats(db)
  return { sent, left: stats.queued }
}
