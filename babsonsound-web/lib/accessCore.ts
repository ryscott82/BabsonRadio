import { isVerifiedOwner } from './ownerRule.ts'
import { badgeActive } from './studioRules.ts'

// The pure part of lib/server/access.ts: who a person is, from their sign-in token claims and their user record. No database, no server imports,
// so the site and the booth fallback Worker (booth-fallback/) decide access the same way.

export type Level = 'guest' | 'student' | 'arts' | 'director' | 'admin'
export const LEVELS: Level[] = ['guest', 'student', 'arts', 'director', 'admin']
export const SCHOOL_EMAIL = /^[a-z0-9._%+-]+@(babson|olin|wellesley)\.edu$/
export const isSchoolEmail = (e?: string | null) => !!e && SCHOOL_EMAIL.test(e.toLowerCase())
export function levelFromLegacy(role: unknown, email: string | null | undefined): Level {
  if (role === 'admin' || role === 'superAdmin' || role === 'developer') return 'admin'
  if (role === 'director') return 'director'
  return isSchoolEmail(email) ? 'student' : 'guest'
}

export type Access = {
  uid: string
  level: Level
  studio: boolean
  radio: boolean
  owner: boolean
  demo: boolean
  schoolVerified: boolean
  studioExpiresAt: number | null
  radioExpiresAt: number | null
  studioExpired: boolean
  radioExpired: boolean
}

export interface AccessInput {
  uid: string
  tokenEmail?: string | null
  emailVerified: boolean
  graceUntil?: unknown
  /** users/{uid}.email */
  docEmail?: unknown
  /** users/{uid}.role (old field) */
  role?: unknown
  demo: boolean
  /** A field of the user record (an invite that was just claimed overrides it). */
  field: (k: string) => unknown
  owners: string[]
  now: number
}

export function computeAccess(i: AccessInput): { access: Access; clearRoleNeedsVerify: boolean } {
  const { field, now } = i
  const email = (i.tokenEmail ?? i.docEmail ?? '').toString().toLowerCase()
  const owner = isVerifiedOwner(email, i.emailVerified, i.owners)
  const demo = i.demo
  const graceOk = typeof i.graceUntil === 'number' && now < i.graceUntil
  const schoolVerified = isSchoolEmail(email) && (i.emailVerified || graceOk)

  const needsVerify = field('roleNeedsVerify') === true
  const gated = needsVerify && !i.emailVerified && !demo
  let level: Level = gated ? (isSchoolEmail(email) ? 'student' : 'guest') : LEVELS.includes(field('level') as Level) ? (field('level') as Level) : levelFromLegacy(i.role, email)
  if (owner) level = 'admin'
  const trusted = schoolVerified || i.emailVerified || demo || owner
  if (level !== 'guest' && !trusted) level = 'guest'

  const high = level === 'admin' || level === 'director' || level === 'arts'
  const expiry = (k: string): number | null => { const v = field(k) as { toMillis?: () => number } | number | null | undefined; return typeof v === 'number' ? v : v?.toMillis?.() ?? null }
  const studioExp = high ? null : expiry('studioExpiresAt'), radioExp = high ? null : expiry('radioExpiresAt')
  const studioFlag = !gated && level === 'student' && field('studioTrained') === true
  const radioFlag = !gated && level === 'student' && field('radioTrained') === true
  return {
    clearRoleNeedsVerify: needsVerify && !gated,
    access: {
      uid: i.uid, level, owner, demo, schoolVerified: schoolVerified || demo,
      studio: high || (studioFlag && badgeActive(studioExp, now)),
      radio: high || (radioFlag && badgeActive(radioExp, now)),
      studioExpiresAt: studioExp, radioExpiresAt: radioExp,
      studioExpired: studioFlag && !badgeActive(studioExp, now),
      radioExpired: radioFlag && !badgeActive(radioExp, now),
    },
  }
}
