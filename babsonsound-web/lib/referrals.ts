// Invite links: babsonradio.com/r/<code>. Everyone gets one (Profile > Invite friends); the E-board's are tracked against a quota
// (E-board > Invites). Pure, so the rules are tested; the server half is lib/server/referrals.ts.

export const REF_COOKIE = 'br_ref'
export const REF_COOKIE_DAYS = 30
/** A new account can be credited to an invite for this long after it was made (any sign-up method claims it on first sign-in). */
export const CLAIM_WINDOW_MS = 7 * 86_400_000
export const DEFAULT_QUOTA = 10
export const SITE = 'https://babsonradio.com'

const RESERVED = new Set(['admin', 'eboard', 'arts', 'babson', 'babsonradio', 'radio', 'sound', 'studio', 'help', 'support', 'staff', 'official', 'qr', 'qr1'])

/** A code as typed or as it arrives in a link: lower case, letters, digits and single dashes, 3 to 24 long. Null when it can't be one. */
export function cleanCode(v: unknown): string | null {
  if (typeof v !== 'string') return null
  const c = v.trim().toLowerCase().replace(/[\s_]+/g, '-').replace(/[^a-z0-9-]/g, '').replace(/-+/g, '-').replace(/^-|-$/g, '')
  return c.length >= 3 && c.length <= 24 ? c : null
}

/** Why a custom code can't be used, or null when it can. */
export function codeProblem(v: unknown): string | null {
  const c = cleanCode(v)
  if (!c) return 'Use 3 to 24 letters, numbers or dashes.'
  if (RESERVED.has(c)) return 'That one is reserved. Try another.'
  return null
}

/** The first code someone gets: their username (Babson usernames are unique), else their first name, plus a few random letters if needed. */
export function suggestCode(username: string, firstName: string, rand: () => number = Math.random): string {
  const base = cleanCode(username) ?? cleanCode(firstName) ?? 'friend'
  return RESERVED.has(base) ? `${base}-${randomTail(rand)}` : base
}
export const randomTail = (rand: () => number = Math.random) =>
  Array.from({ length: 4 }, () => 'abcdefghjkmnpqrstuvwxyz23456789'[Math.floor(rand() * 31)]).join('')

export const linkOf = (code: string, site = SITE) => `${site}/r/${code}`

/** Whether a sign-in may still credit an invite: a new account, never credited before, and not inviting itself. */
export function canClaim(o: { joinedAt: number | null; referredBy?: string | null; now: number; ownerUid: string | null; uid: string }): boolean {
  if (!o.ownerUid || o.ownerUid === o.uid || o.referredBy) return false
  return o.joinedAt !== null && o.now - o.joinedAt <= CLAIM_WINDOW_MS
}

/** Quota progress for the Invites page. */
export function progressOf(count: number, quota: number) {
  const q = Math.max(0, Math.round(quota))
  return { count, quota: q, met: q > 0 && count >= q, pct: q > 0 ? Math.min(100, Math.round((count / q) * 100)) : 0 }
}
