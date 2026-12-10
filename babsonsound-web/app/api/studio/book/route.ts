import { adminDb } from '@/lib/server/admin'
import { HttpError, handle, readJson, requireUser } from '@/lib/server/http'
import { bookStudio, requireStudioBadge, resolveGuests } from '@/lib/server/studioBook'
import { loadStudioRules } from '@/lib/server/studioRules'
import { bookingKind, cleanGuests } from '@/lib/studioBookCore'

export const runtime = 'nodejs'

// Book the studio: { startAt (ms), durationMin, guests: [{ name, email } | { id }], justMe, policyAck: true, kind?: 'live' | 'record' | 'studio', strikeAck?, reason? (what it is for, up to 200 characters) }.
// Members with the Studio badge. Confirms at once. policyAck is "I have entered all people that will be attending with me"; a live show also needs strikeAck
// ("I understand missed shows can cause a strike or being sent to community standards").
// Rules (opening hours, 30-minute steps, 30 to 90 minutes, holds, look-ahead, capacity) come from Admin > Settings. Quiet hours never block: the reply says
// { quiet, warning }. Reply: { id, startAt, endAt, durationMin, status, quiet, warning }.
export async function POST(req: Request) {
  return handle(async () => {
    const t = await requireUser(req)
    await requireStudioBadge(t)
    const b = await readJson(req)
    if (b.policyAck !== true) throw new HttpError(400, 'Tick the box to say you entered everyone coming with you.', 'BR-BKG-005')
    const kind = bookingKind(b.kind)
    if (kind === 'live' && b.strikeAck !== true) throw new HttpError(400, 'Tick the box about missed shows to book a live show.', 'BR-BKG-005')
    const db = adminDb()
    const rules = await loadStudioRules(db)
    const g = cleanGuests(b.guests, b.justMe, rules.capacity)
    if (!g.ok) throw new HttpError(400, g.error, 'BR-BKG-004')
    const guests = await resolveGuests(db, t.uid, g.guests)
    return bookStudio(db, t, { startMs: Number(b.startAt), durationMin: Number(b.durationMin), guests, justMe: g.justMe, kind, reason: typeof b.reason === 'string' ? b.reason.trim().slice(0, 200) : '' })
  })
}
