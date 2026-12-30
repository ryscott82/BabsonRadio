import 'server-only'
import { FieldValue, Timestamp, type Firestore } from 'firebase-admin/firestore'
import { DEFAULT_QUOTA, canClaim, cleanCode, codeProblem, linkOf, randomTail, suggestCode } from '../referrals'
import { HttpError } from './http'

// Invite links (lib/referrals.ts). referralCodes/{code} = { uid, clicks, createdAt }; the owner's profile keeps refCode and referralCount;
// the new member's profile keeps referredBy / referredCode / referredAt, and referrals/{newUid} logs it for the E-board page.

const codes = (db: Firestore) => db.collection('referralCodes')
export const quotaDoc = (db: Firestore) => db.collection('ops').doc('referrals')

export async function loadQuota(db: Firestore): Promise<number> {
  const q = Number((await quotaDoc(db).get()).get('quota'))
  return Number.isFinite(q) && q >= 0 ? q : DEFAULT_QUOTA
}

/** This person's code, making one the first time (their username when it's free). */
export async function codeFor(db: Firestore, uid: string): Promise<string> {
  const userRef = db.collection('users').doc(uid)
  const u = await userRef.get()
  const have = u.get('refCode') as string | undefined
  if (have) return have
  let want = suggestCode(String(u.get('username') ?? ''), String(u.get('firstName') ?? ''))
  for (let i = 0; i < 5; i++) {
    const code = want
    const ok = await db.runTransaction(async tx => {
      const c = await tx.get(codes(db).doc(code))
      if (c.exists && c.get('uid') !== uid) return false
      tx.set(codes(db).doc(code), { uid, clicks: c.get('clicks') ?? 0, createdAt: c.get('createdAt') ?? Timestamp.now() }, { merge: true })
      tx.set(userRef, { refCode: code }, { merge: true })
      return true
    })
    if (ok) return code
    want = `${want.slice(0, 19)}-${randomTail()}`
  }
  throw new HttpError(503, 'Could not make an invite link. Try again.')
}

/** Changes this person's code. The old code keeps working for them, so links already shared still count. */
export async function setCustomCode(db: Firestore, uid: string, raw: unknown): Promise<string> {
  const problem = codeProblem(raw)
  if (problem) throw new HttpError(400, problem)
  const code = cleanCode(raw)!
  const userRef = db.collection('users').doc(uid)
  await db.runTransaction(async tx => {
    const c = await tx.get(codes(db).doc(code))
    if (c.exists && c.get('uid') !== uid) throw new HttpError(409, 'Someone already has that link. Try another.')
    if (!c.exists) tx.set(codes(db).doc(code), { uid, clicks: 0, createdAt: Timestamp.now() })
    tx.set(userRef, { refCode: code }, { merge: true })
  })
  return code
}

/** Who owns a code, or null. */
export async function ownerOf(db: Firestore, raw: unknown): Promise<string | null> {
  const code = cleanCode(raw)
  if (!code) return null
  const c = await codes(db).doc(code).get()
  return c.exists ? String(c.get('uid')) : null
}

export async function countClick(db: Firestore, raw: unknown) {
  const code = cleanCode(raw)
  if (!code) return false
  const ref = codes(db).doc(code)
  const c = await ref.get()
  if (!c.exists) return false
  await ref.update({ clicks: FieldValue.increment(1), lastClickAt: Timestamp.now() })
  return true
}

/** Credits a new member to the invite they arrived on. Returns whether it counted. */
export async function claimReferral(db: Firestore, uid: string, raw: unknown, now = Date.now()): Promise<boolean> {
  const code = cleanCode(raw)
  if (!code) return false
  const userRef = db.collection('users').doc(uid)
  return db.runTransaction(async tx => {
    const [c, u] = await Promise.all([tx.get(codes(db).doc(code)), tx.get(userRef)])
    if (!c.exists || !u.exists) return false
    const owner = String(c.get('uid'))
    const joinedAt = (u.get('joinedAt') as Timestamp | undefined)?.toMillis?.() ?? null
    if (!canClaim({ joinedAt, referredBy: u.get('referredBy') as string | undefined, now, ownerUid: owner, uid })) return false
    tx.set(userRef, { referredBy: owner, referredCode: code, referredAt: Timestamp.fromMillis(now) }, { merge: true })
    tx.set(db.collection('users').doc(owner), { referralCount: FieldValue.increment(1) }, { merge: true })
    tx.set(codes(db).doc(code), { joins: FieldValue.increment(1) }, { merge: true })
    tx.set(db.collection('referrals').doc(uid), {
      by: owner, code, at: Timestamp.fromMillis(now), accountType: String(u.get('accountType') ?? ''), name: [u.get('firstName'), u.get('lastName')].filter(Boolean).join(' '),
    })
    return true
  })
}

export async function mySummary(db: Firestore, uid: string) {
  const code = await codeFor(db, uid)
  const [u, c, quota] = await Promise.all([db.collection('users').doc(uid).get(), codes(db).doc(code).get(), loadQuota(db)])
  const level = String(u.get('level') ?? 'guest')
  return {
    code, link: linkOf(code), count: Number(u.get('referralCount') ?? 0), clicks: Number(c.get('clicks') ?? 0),
    quota: level === 'director' || level === 'admin' ? quota : null,
  }
}
