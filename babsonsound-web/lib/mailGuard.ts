// The send guard's rules, kept pure (no Firestore, no Resend) so the tests can load them. The server half is lib/server/mailGuard.ts.
//
// Resend's Free plan allows 100 emails a day and 3,000 a month. These numbers live in code on purpose: nobody can raise them by accident from
// a Settings page. If the plan is upgraded, change them here.

export const MAIL_LIMITS = {
  dayHard: 100,        // Resend's daily cap
  monthHard: 3000,     // Resend's monthly cap
  dayRoutine: 90,      // priority B and C stop here, the last 10 of the day are kept for priority A
  monthRoutine: 2700,  // priority B stops here, the last 300 of the month are kept for priority A
  bulkDay: 60,         // bulk mail (priority C) never uses more than this many of a day's 100
  bulkMonth: 2000,     // and nothing bulk goes out once the month's total reaches this
} as const

/**
 * A: always sends (until Resend's own cap): strikes, password and verification mail, show decisions, account deleted.
 * B: routine mail, stops at the routine ceilings: reminders, confirmations, training notices, E-board mail.
 * C: bulk mail to many people who did not just ask: launch email, announcements, birthdays, friend invites. Goes in small daily portions.
 */
export type MailPriority = 'A' | 'B' | 'C'

export interface MailCounts {
  day: number        // emails counted today (Eastern)
  month: number      // emails counted this month (Eastern)
  bulkDay: number    // of today's, how many were priority C
}

export type MailVerdict = { ok: true } | { ok: false; wait: 'tomorrow' | 'next-month'; why: string }

/** May one more email of this priority go out right now? A blocked mail is queued, never dropped. */
export function decideSend(p: MailPriority, c: MailCounts): MailVerdict {
  const L = MAIL_LIMITS
  if (c.month >= L.monthHard) return { ok: false, wait: 'next-month', why: 'monthly limit reached' }
  if (c.day >= L.dayHard) return { ok: false, wait: 'tomorrow', why: 'daily limit reached' }
  if (p === 'A') return { ok: true }
  if (c.month >= L.monthRoutine) return { ok: false, wait: 'next-month', why: 'monthly routine ceiling reached (the rest is kept for strikes, sign-in and show decisions)' }
  if (c.day >= L.dayRoutine) return { ok: false, wait: 'tomorrow', why: 'daily routine ceiling reached (the rest is kept for strikes, sign-in and show decisions)' }
  if (p === 'B') return { ok: true }
  if (c.month >= L.bulkMonth) return { ok: false, wait: 'next-month', why: 'bulk mail stops once the month reaches 2,000 emails' }
  if (c.bulkDay >= L.bulkDay) return { ok: false, wait: 'tomorrow', why: 'bulk mail is limited to 60 a day' }
  return { ok: true }
}

/** Owner-alert thresholds: 70 and 90 percent of the month, and 80 emails in a day. */
export const MAIL_ALERTS = [
  { key: 'month70', period: 'month', at: Math.ceil(MAIL_LIMITS.monthHard * 0.7), text: '70 percent of this month’s 3,000 emails are used' },
  { key: 'month90', period: 'month', at: Math.ceil(MAIL_LIMITS.monthHard * 0.9), text: '90 percent of this month’s 3,000 emails are used' },
  { key: 'day80', period: 'day', at: 80, text: '80 of today’s 100 emails are used' },
] as const

/** Alerts newly crossed when a count goes from `before` to `after` (day and month counts). */
export function alertsCrossed(before: { day: number; month: number }, after: { day: number; month: number }) {
  return MAIL_ALERTS.filter(a => before[a.period] < a.at && after[a.period] >= a.at)
}

/** Eastern-time keys for the counter documents: "2026-12-12" and "2026-12". */
export function counterKeys(now: number): { day: string; month: string } {
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(now))
  return { day: p, month: p.slice(0, 7) }
}

/** How many more emails of this priority could be sent right now. Used by the Settings page and to size a bulk portion. */
export function roomLeft(p: MailPriority, c: MailCounts): number {
  const L = MAIL_LIMITS
  const monthCap = p === 'A' ? L.monthHard : p === 'B' ? L.monthRoutine : L.bulkMonth
  const dayCap = p === 'A' ? L.dayHard : L.dayRoutine
  let n = Math.min(monthCap - c.month, dayCap - c.day)
  if (p === 'C') n = Math.min(n, L.bulkDay - c.bulkDay)
  return Math.max(0, n)
}
