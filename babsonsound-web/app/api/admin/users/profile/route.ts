import { adminDb } from '@/lib/server/admin'
import { HttpError, handle, requirePeopleStaff } from '@/lib/server/http'
import { shapeProfile, type ProfileSlot } from '@/lib/userProfile'
import { standingFlag } from '@/lib/strikesAdmin'
import { KIND_TEXT } from '@/lib/strikesCore'

export const runtime = 'nodejs'

// One person's profile for staff (E-board, BabsonARTS and Admin): name, role, training, their show requests (clean or explicit allowed) and their strikes. No email, phone or Instagram.
export async function GET(req: Request) {
  return handle(async () => {
    await requirePeopleStaff(req)
    const uid = new URL(req.url).searchParams.get('uid') ?? ''
    if (!/^[A-Za-z0-9_-]{6,128}$/.test(uid)) throw new HttpError(400, 'Pick a person first.')
    const db = adminDb()
    const [u, slots, strikeSnap] = await Promise.all([db.collection('users').doc(uid).get(), db.collection('slotRequests').where('requesterUid', '==', uid).get(), db.collection('strikes').where('uid', '==', uid).limit(30).get()])
    if (!u.exists || u.get('demo') === true) throw new HttpError(404, 'That person was not found.')
    const ms = (v: unknown) => (v && typeof (v as { toMillis?: () => number }).toMillis === 'function' ? (v as { toMillis: () => number }).toMillis() : null)
    const rows: ProfileSlot[] = slots.docs.map(d => ({ id: d.id, title: String(d.get('title') ?? ''), startAt: ms(d.get('startAt')) ?? 0, type: String(d.get('type') ?? ''), status: String(d.get('status') ?? ''), cleanHours: typeof d.get('cleanHours') === 'boolean' ? (d.get('cleanHours') as boolean) : undefined }))
    const strikes = strikeSnap.docs.map(d => ({ id: d.id, kind: (KIND_TEXT as Record<string, string>)[String(d.get('kind'))] ?? String(d.get('kind') ?? ''), status: String(d.get('status') ?? ''), note: String(d.get('note') ?? ''), at: ms(d.get('at')) ?? 0 })).sort((a, b) => b.at - a.at)
    const standing = standingFlag(Number(u.get('strikeLevel') ?? 0) || 0, typeof u.get('bannedUntil') === 'number' ? (u.get('bannedUntil') as number) : null) || 'Good standing'
    return { ...shapeProfile({
      firstName: u.get('firstName'), displayName: u.get('displayName'), lastName: u.get('lastName'), gradYear: u.get('gradYear') ? String(u.get('gradYear')) : '', level: u.get('level'),
      radioTrained: u.get('radioTrained') === true, radioExpiresAt: ms(u.get('radioExpiresAt')), studioTrained: u.get('studioTrained') === true, studioExpiresAt: ms(u.get('studioExpiresAt')),
    }, rows, Date.now()), standing, strikes }
  })
}
