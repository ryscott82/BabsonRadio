import 'server-only'
import type { DecodedIdToken } from 'firebase-admin/auth'
import { createHash } from 'node:crypto'
import { FieldValue } from 'firebase-admin/firestore'
import { adminDb } from './admin'
import { isListedOwner } from '../ownerRule'
import { LEVELS, SCHOOL_EMAIL, computeAccess, isSchoolEmail, levelFromLegacy, type Access, type Level } from '../accessCore'

export { LEVELS, SCHOOL_EMAIL, isSchoolEmail, levelFromLegacy, type Level, type Access }

/** Exact school domains: subdomains (students.babson.edu) are NOT matched. */
export const schoolOf = (e?: string | null) => (e ? e.toLowerCase().match(/@(babson|olin|wellesley)\.edu$/)?.[1] ?? null : null)

/** Owner accounts (env OWNER_EMAILS, comma separated). Cannot be demoted or deleted by anyone else. */
export const ownerEmails = () => (process.env.OWNER_EMAILS ?? '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean)
export const isOwnerEmail = (e?: string | null) => isListedOwner(e, ownerEmails())

/** Roles given to an email before it has an account: roleInvites/{sha256(email)}. */
export const inviteKey = (email: string) => createHash('sha256').update(email.trim().toLowerCase()).digest('hex')

/**
 * The first time a person is seen (at sign-up, or on their first request), any invite for their email is moved onto their profile, so the role
 * shows right away. A role claimed before the email is verified is marked `roleNeedsVerify`: it gives no privileges until the email is verified
 * (see accessOf), so nobody can use an invited address before its owner. Runs once per account.
 */
async function claimInvite(email: string, doc: FirebaseFirestore.DocumentSnapshot, verified: boolean): Promise<Record<string, unknown>> {
  const db = adminDb()
  const ref = db.collection('roleInvites').doc(inviteKey(email))
  const inv = await ref.get()
  const patch: Record<string, unknown> = { inviteChecked: true }
  if (inv.exists) {
    patch.level = LEVELS.includes(inv.get('level')) ? inv.get('level') : 'student'
    if (typeof inv.get('studioTrained') === 'boolean') patch.studioTrained = inv.get('studioTrained')
    if (typeof inv.get('radioTrained') === 'boolean') patch.radioTrained = inv.get('radioTrained')
    if (!verified) patch.roleNeedsVerify = true
    await ref.delete()
  }
  await doc.ref.update(patch)
  return patch
}

/** Called right after an account is created: attaches any role saved for that email now (it still waits for verification to take effect). */
export async function applyInviteNow(uid: string, email: string): Promise<void> {
  const doc = await adminDb().collection('users').doc(uid).get()
  if (doc.exists && doc.get('inviteChecked') !== true) await claimInvite(email.trim().toLowerCase(), doc, false)
  forgetAccess(uid)
}

const cache = new Map<string, { at: number; a: Access }>()
const TTL = 45_000
export const forgetAccess = (uid?: string) => { if (uid) cache.delete(uid); else cache.clear() }

/** Effective access for a verified token. One Firestore read, cached ~45 seconds per person. */
export async function accessOf(t: DecodedIdToken): Promise<Access> {
  const hit = cache.get(t.uid)
  const now = Date.now()
  if (hit && now - hit.at < TTL) return hit.a
  const doc = await adminDb().collection('users').doc(t.uid).get()
  const email = (t.email ?? doc.get('email') ?? '').toLowerCase()
  const claimed = doc.exists && email && doc.get('inviteChecked') !== true ? await claimInvite(email, doc, t.email_verified === true) : {}
  const { access: a, clearRoleNeedsVerify } = computeAccess({
    uid: t.uid, tokenEmail: t.email, docEmail: doc.get('email'), role: doc.get('role'), emailVerified: t.email_verified === true, graceUntil: t.graceUntil,
    demo: doc.get('demo') === true, field: (k: string) => (k in claimed ? claimed[k] : doc.get(k)), owners: ownerEmails(), now,
  })
  if (clearRoleNeedsVerify) doc.ref.update({ roleNeedsVerify: FieldValue.delete() }).catch(() => {})
  if (cache.size > 2000) cache.clear()
  cache.set(t.uid, { at: now, a })
  return a
}

export const rank = (l: Level) => LEVELS.indexOf(l)
