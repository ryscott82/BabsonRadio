import { FieldValue, Timestamp } from 'firebase-admin/firestore'
import { adminDb } from '@/lib/server/admin'
import { deleteAccountData } from '@/lib/server/deleteAccount'
import { assertCleanName } from '@/lib/server/wordFilter'
import { HttpError, handle, readJson, requireUser, str } from '@/lib/server/http'
import { accessOf } from '@/lib/server/access'
import { encryptJson } from '@/lib/server/pii'
import { indexKeyFromE164 } from '@/lib/server/phone'
import { phoneHashOf, savePhone } from '@/lib/server/phoneStore'
import { normalizeUS } from '@/lib/phone'
import { validGradYear } from '@/lib/terms'
import { ageOn } from '@/lib/age'
import { nameLower } from '@/lib/studioBookCore'

export const runtime = 'nodejs'

// The one-time "tell us about you" step after signing in: name, phone, graduation year and a birthday (or, if the person
// would rather not share it, an optional "I am 18 or older" tick). The birthday is saved encrypted. A birthday under 13 still
// deletes the account (kept as a safety net); there is no parent or guardian step.
export async function POST(req: Request) {
  return handle(async () => {
    const t = await requireUser(req)
    if ((await accessOf(t)).demo) return { ok: true } // the Apple reviewer account skips this step
    const b = await readJson(req)
    const db = adminDb()
    const ref = db.collection('users').doc(t.uid)
    const u = await ref.get()
    if (!u.exists) throw new HttpError(404, 'Profile not found.')
    const guest = (u.get('level') ?? u.get('role')) === 'guest'

    // 1. Age first, so an under-13 never gets any more of their data stored.
    let age: number | null = null
    let saved: Record<string, unknown>
    const bd = (b.birthdate ?? null) as { year?: unknown; month?: unknown; day?: unknown } | null
    if (bd) {
      age = ageOn(Number(bd.year), Number(bd.month), Number(bd.day))
      if (age === null) throw new HttpError(400, 'Pick a real birthday.', 'BR-AGE-003')
      saved = { birthdate: { year: Number(bd.year), month: Number(bd.month), day: Number(bd.day) } }
    } else if (b.over18 === true) {
      // Older app builds may still send an age range, which is ignored. The optional "I am 18 or older" tick is enough.
      age = 18
      saved = { over18: true }
    } else {
      // Terms acceptance at sign-up counts as 13+. Nothing else is asked about age.
      age = 18
      saved = {}
    }
    if (age < 13) {
      await deleteAccountData(t.uid)
      throw new HttpError(403, 'Babson Radio is for people 13 and older. Your account and info were deleted.', 'BR-AGE-001')
    }
    const minor = bd ? age < 18 : false

    // 2. Contact details.
    const firstName = str(b.firstName, 40), lastName = str(b.lastName, 60)
    if (!firstName) throw new HttpError(400, 'Enter your first name.')
    await assertCleanName(db, firstName, lastName)
    const update: Record<string, unknown> = { firstName, lastName, nameLower: nameLower(firstName, lastName), displayName: firstName }

    if (!guest) {
      // Phone and graduation year are optional. Skipping the phone number is fine.
      const rawPhone = str(b.phone, 30), phone = normalizeUS(rawPhone)
      if (rawPhone && !phone) throw new HttpError(400, 'Enter a valid 10-digit US phone number, or leave it blank.')
      const gradYear = str(b.gradYear, 10)
      if (gradYear && !validGradYear(gradYear)) throw new HttpError(400, 'Pick a valid graduation year.', 'BR-ACC-018')
      if (gradYear) update.gradYear = gradYear
      // Stored as phoneEncrypted + phoneHash + phoneVerified=false (lib/server/phoneStore.ts); Babson's own lines are refused.
      if (phone && (await phoneHashOf(u)) !== (await indexKeyFromE164(phone))) await savePhone(db, t.uid, phone)
    }

    // 3. Save. The birthday/range is only ever stored encrypted; "minor" is a plain yes/no so the server can act on it.
    update.ageData = encryptJson({ ...saved, savedAt: new Date().toISOString() })
    update.minor = minor
    update.parentalConsent = FieldValue.delete() // no longer asked; clears any old value
    if (b.over18 === true) update.over18 = true
    update.onboardedAt = Timestamp.now()
    await ref.update(update)
    return { ok: true }
  })
}
