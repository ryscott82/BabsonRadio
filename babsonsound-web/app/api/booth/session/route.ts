import { FieldValue } from 'firebase-admin/firestore'
import { adminDb } from '@/lib/server/admin'
import { HttpError, handle, readJson, requireUser, str } from '@/lib/server/http'
import { accessOf } from '@/lib/server/access'
import { crewList, crewFresh } from '@/lib/crew'
import { adPlan, boothPermit, crewRef, loadCrew, boothSecret, hostedBefore, latestNote, nextOnAir, shownCrew, shownNote, showOnAirNow, touchSession } from '@/lib/server/booth'
import { boothRole, mayExitPanel, signToken, TOKEN_TTL_MS, verifyAttest } from '@/lib/booth'
import { censor } from '@/lib/server/wordFilter'
import { liveRequestState } from '@/lib/server/liveRequest'
import { mayRequest } from '@/lib/liveRequest'

export const runtime = 'nodejs'

// Studio PC sign-in. The page sends a nonce signed by the helper on the studio PC ({nonce, sig}), so this only works there.
// Logs the sign-in (or keeps the current session alive), says whether this person can go live now, and returns a 15-minute
// control token for the helper (l=true lets it go live; otherwise it can only end the stream; r=true lets it record a show; x=true lets it close the booth panel). The page calls this every few minutes.
export async function POST(req: Request) {
  return handle(async () => {
    const db = adminDb()
    const now = Date.now()
    const secret = boothSecret()
    const b = await readJson(req)
    if (!verifyAttest(secret, str(b.nonce, 100), str(b.sig, 100), now)) {
      throw new HttpError(403, 'Open this page on the studio PC.', 'BR-BTH-001')
    }
    const t = await requireUser(req)
    const a = await accessOf(t)
    if (a.level === 'guest') throw new HttpError(403, 'This is for Babson, Olin and Wellesley students.', 'BR-PERM-001')

    const u = await db.collection('users').doc(t.uid).get()
    const name = [u.get('firstName'), u.get('lastName')].filter(Boolean).join(' ') || String(u.get('displayName') ?? t.email ?? 'Member')
    const [hosted, showRunning] = await Promise.all([hostedBefore(db, t.uid, u.get('hostedLive')), showOnAirNow(db, now)])
    let p = await boothPermit(db, t.uid, a, now, { hostedBefore: hosted, showRunning })
    // No show booked, but the E-board or an admin said yes to this sign-in's "Request to go live".
    const asked = !p.canGoLive && a.radio ? await liveRequestState(db, str(b.sessionId, 64), t.uid, now) : 'none'
    if (asked === 'allowed') p = { ...p, canGoLive: true, reason: '' }
    const canRequest = mayRequest({ canGoLive: p.canGoLive, radio: a.radio, level: a.level })
    const sessionId = await touchSession(db, str(b.sessionId, 64), {
      uid: t.uid, name, email: t.email ?? '', level: a.level, canGoLive: p.canGoLive,
    }, now)
    // The studio crew: this person is the driver. The same driver keeps the crew; a different driver starts alone.
    const prev = await loadCrew(db)
    const keep = crewFresh(prev, now) && prev.driverUid === t.uid
    await crewRef(db).set({
      driverUid: t.uid, driverName: name, sessionId, updatedAt: now, members: keep ? prev.members : {},
    })
    // After a takeover the new session keeps the crew (the old driver included), so they are linked to the show too.
    if (keep && Object.keys(prev.members).length) await db.collection('boothSessions').doc(sessionId).update({ crewUids: FieldValue.arrayUnion(...Object.keys(prev.members)) }).catch(() => {})
    const tokenExp = now + TOKEN_TTL_MS
    const [ads, note, next] = await Promise.all([
      adPlan(db), latestNote(db, now).catch(() => null), nextOnAir(db, p.show?.endAt ?? now, now).catch(() => null),
    ])
    // r: Record a show (the Studio badge; E-board and admins always have it). The studio PC sends this token back with the recording.
    const canRecord = a.studio === true
    const role = boothRole(a.level)
    return {
      crew: keep ? shownCrew(crewList(prev)) : [], sessionId, name: censor(name), firstName: censor(String(u.get('firstName') ?? '') || name.split(' ')[0]), level: a.level, role, ...p, ads, note: shownNote(note), next, canRecord, canRequest, liveRequest: asked,
      // Not trained (no radio or studio badge, not staff): the booth shows the training instead of the panel.
      untrained: !a.radio && !canRecord && a.level !== 'admin' && a.level !== 'director', trainingEnded: !a.radio && !!a.radioExpired,
      // x: only E-board and Admin may use the helper's Exit panel (the helper refuses /exit-booth without it).
      token: signToken(secret, { u: t.uid, n: name, s: sessionId, l: p.canGoLive, r: canRecord, x: mayExitPanel(role), exp: tokenExp }),
      tokenExp,
    }
  })
}
