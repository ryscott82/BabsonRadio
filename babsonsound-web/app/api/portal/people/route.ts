import { FieldValue, Timestamp } from 'firebase-admin/firestore'
import { adminAuth, adminDb } from '@/lib/server/admin'
import { HttpError, handle, readJson, requirePeopleStaff, str } from '@/lib/server/http'
import { forgetAccess, isOwnerEmail } from '@/lib/server/access'
import { asLevel } from '@/lib/portals'
import { badgeExpiry } from '@/lib/studioRules'
import { standingFlag } from '@/lib/strikesAdmin'

export const runtime = 'nodejs'

// People and permissions for the E-board, BabsonARTS and Admins: who is a member, their training badges and standing. Never an email, phone or Instagram handle.
// Staff roles (BabsonARTS, E-board, Admin) are NOT set here: that is /api/arts/staff (BabsonARTS and Admins only) or the Admin Users page.
export async function GET(req: Request) {
  return handle(async () => {
    await requirePeopleStaff(req)
    const snap = await adminDb().collection('users').orderBy('joinedAt', 'desc').limit(500).get()
    const now = Date.now()
    return {
      people: snap.docs.filter(d => d.get('demo') !== true && asLevel(d.get('level')) !== 'guest').map(d => {
        const bannedUntil = typeof d.get('bannedUntil') === 'number' ? (d.get('bannedUntil') as number) : null
        return {
          id: d.id,
          name: [d.get('firstName') ?? d.get('displayName') ?? '', d.get('lastName') ?? ''].join(' ').trim() || 'Unknown',
          gradYear: String(d.get('gradYear') ?? ''), level: asLevel(d.get('level')),
          studioTrained: d.get('studioTrained') === true, radioTrained: d.get('radioTrained') === true,
          standing: standingFlag(Number(d.get('strikeLevel') ?? 0) || 0, bannedUntil, now),
        }
      }),
    }
  }, { 'Cache-Control': 'private, no-store' })
}

// { uid, studioTrained?: boolean, radioTrained?: boolean }: set a member's training badges by hand (they end the next June 30, like the rest).
export async function POST(req: Request) {
  return handle(async () => {
    const me = await requirePeopleStaff(req)
    const b = await readJson(req)
    const uid = str(b.uid, 128)
    if (!uid) throw new HttpError(400, 'Pick a person.')
    if (typeof b.studioTrained !== 'boolean' && typeof b.radioTrained !== 'boolean') throw new HttpError(400, 'Nothing to change.')
    const db = adminDb()
    const ref = db.collection('users').doc(uid)
    const u = await ref.get()
    if (!u.exists || u.get('demo') === true) throw new HttpError(404, 'That person was not found.')
    if (asLevel(u.get('level')) === 'guest') throw new HttpError(400, 'Guests cannot hold training badges.')
    if (isOwnerEmail(String(u.get('email') ?? '').toLowerCase())) throw new HttpError(403, 'Owner accounts cannot be changed.')
    const update: Record<string, unknown> = {}
    if (typeof b.studioTrained === 'boolean') { update.studioTrained = b.studioTrained; update.studioExpiresAt = b.studioTrained ? Timestamp.fromMillis(badgeExpiry(Date.now())) : FieldValue.delete() }
    if (typeof b.radioTrained === 'boolean') { update.radioTrained = b.radioTrained; update.radioExpiresAt = b.radioTrained ? Timestamp.fromMillis(badgeExpiry(Date.now())) : FieldValue.delete() }
    if (!(await adminAuth().getUser(uid)).emailVerified) update.roleNeedsVerify = true // gives nothing until the email is verified
    await ref.update(update)
    forgetAccess(uid)
    await db.collection('hostActions').add({ uid: me.uid, action: 'badge-set', show: '(people)', detail: `${uid}: ${JSON.stringify({ s: b.studioTrained, r: b.radioTrained })}`.slice(0, 160), at: Timestamp.now() }).catch(() => {})
    return { ok: true }
  })
}
