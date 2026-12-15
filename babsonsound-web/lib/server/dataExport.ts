import 'server-only'
import { createHash, randomBytes } from 'node:crypto'
import { Timestamp, type Firestore } from 'firebase-admin/firestore'
import { adminAuth, adminBucket } from './admin'
import { decryptJson } from './pii'
import { readPhone } from './phoneStore'
import { sendTemplate } from './mailer'
import { HttpError } from './http'
import { SITE } from '../mailTemplates'
import { EXPORT_KEEP_MS, cleanProfile, exportWaitMs, jsonSafe } from '../dataExport'

// "Download my data", fully automatic: build the file, store it for 30 days, email a private link, delete it when it expires.
//   dataExports/{id}  { uid, tokenHash, path, createdAt, expiresAt }       file: exports/{uid}/{id}.json in the Storage bucket
const sha = (s: string) => createHash('sha256').update(s).digest('hex')

/** Everything we keep about a person, as plain JSON. Each source is read on its own so one failure never blocks the rest. */
async function buildExport(db: Firestore, uid: string): Promise<Record<string, unknown>> {
  const out: Record<string, unknown> = { exportedAt: new Date().toISOString(), uid }
  const userSnap = await db.collection('users').doc(uid).get()
  if (!userSnap.exists) throw new HttpError(404, 'Profile not found.')
  const profile = cleanProfile(userSnap.data() ?? {})
  try { const p = readPhone(userSnap); if (p) profile.phone = p } catch { /* unreadable: leave it out */ }
  try { const enc = userSnap.get('ageData'); if (typeof enc === 'string' && enc) profile.birthdayOrAge = decryptJson(enc) } catch { /* same */ }
  out.profile = profile
  try { const a = await adminAuth().getUser(uid); out.account = { email: a.email, emailVerified: a.emailVerified, createdAt: a.metadata.creationTime, lastSignInAt: a.metadata.lastSignInTime } } catch { /* ignore */ }

  const list = async (name: string, f: () => Promise<FirebaseFirestore.QuerySnapshot>) => {
    try { out[name] = (await f()).docs.slice(0, 2000).map(d => ({ id: d.id, ...(jsonSafe(d.data()) as object) })) } catch (e) { console.error('[export]', name, e); out[name] = [] }
  }
  const by = (col: string, field = 'uid') => () => db.collection(col).where(field, '==', uid).get()
  await Promise.all([
    list('showRatings', by('ratings')), list('songRatings', by('songRatings')), list('likes', by('likes')),
    list('studioBookings', by('studioBookings')), list('showRequests', by('slotRequests', 'requesterUid')), list('showSlots', by('airSlots', 'requesterUid')),
    list('strikes', by('strikes')), list('trainingAttendance', by('trainingAttendance')),
    list('friends', () => db.collection('users').doc(uid).collection('connections').get()),
  ])
  return out
}

/** Makes the file, stores it, emails the link. Throws HttpError for the daily limit. Returns the address it was sent to. */
export async function requestDataExport(db: Firestore, uid: string, email: string, firstName: string, now = Date.now()): Promise<string> {
  const last = await db.collection('dataExports').where('uid', '==', uid).orderBy('createdAt', 'desc').limit(1).get()
  const wait = exportWaitMs(last.empty ? null : (last.docs[0].get('createdAt') as Timestamp).toMillis(), now)
  if (wait > 0) throw new HttpError(429, 'You already asked for your data today. Check your email, or try again tomorrow.', 'BR-ACC-030')

  const ref = db.collection('dataExports').doc()
  const token = randomBytes(24).toString('base64url')
  const path = `exports/${uid}/${ref.id}.json`
  await adminBucket().file(path).save(JSON.stringify(await buildExport(db, uid), null, 2), { contentType: 'application/json', resumable: false })
  await ref.set({ uid, tokenHash: sha(token), path, createdAt: Timestamp.fromMillis(now), expiresAt: Timestamp.fromMillis(now + EXPORT_KEEP_MS) })

  const r = await sendTemplate('dataExport', email, { first_name: firstName, download_link: `${SITE}/api/data-export/${ref.id}?t=${token}` }, {}, db)
  if (r === 'failed' || r === 'unconfigured') {
    await adminBucket().file(path).delete().catch(() => {}); await ref.delete()
    throw new HttpError(503, 'We could not send the email. Try again in a bit.', 'BR-SRV-000')
  }
  return email
}

/** The file for a valid link, or null (wrong or expired). */
export async function readExportFile(db: Firestore, id: string, token: string, now = Date.now()): Promise<Buffer | null> {
  if (!/^[A-Za-z0-9]{10,40}$/.test(id) || !token) return null
  const d = await db.collection('dataExports').doc(id).get()
  if (!d.exists || d.get('tokenHash') !== sha(token) || (d.get('expiresAt') as Timestamp).toMillis() <= now) return null
  const [buf] = await adminBucket().file(d.get('path') as string).download()
  return buf
}

async function dropExport(d: FirebaseFirestore.QueryDocumentSnapshot) {
  await adminBucket().file(d.get('path') as string).delete().catch(() => {})
  await d.ref.delete()
}

/** Housekeeping: delete files older than 30 days. */
export async function purgeExpiredExports(db: Firestore, now = Date.now()): Promise<number> {
  const snap = await db.collection('dataExports').where('expiresAt', '<=', Timestamp.fromMillis(now)).limit(50).get()
  for (const d of snap.docs) await dropExport(d)
  return snap.size
}

/** Account deletion: remove this person's files at once. */
export async function deleteExportsOf(db: Firestore, uid: string): Promise<void> {
  const snap = await db.collection('dataExports').where('uid', '==', uid).get()
  for (const d of snap.docs) await dropExport(d)
}
