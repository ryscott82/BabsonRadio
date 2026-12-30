import { Timestamp } from 'firebase-admin/firestore'
import { adminDb } from '@/lib/server/admin'
import { HttpError, handle, readJson, requireAdmin, requireDirector } from '@/lib/server/http'
import { codeFor, loadQuota, quotaDoc } from '@/lib/server/referrals'
import { linkOf, progressOf } from '@/lib/referrals'

export const runtime = 'nodejs'

// E-board > Invites: every E-board member's link and how many joined from it against the quota, the top other inviters, and recent joins.
// GET for E-board and Admins; PATCH { quota } for Admins.
export async function GET(req: Request) {
  return handle(async () => {
    await requireDirector(req)
    const db = adminDb()
    const [board, top, recent, quota] = await Promise.all([
      db.collection('users').where('level', 'in', ['director', 'admin']).get(),
      db.collection('users').orderBy('referralCount', 'desc').limit(25).get(),
      db.collection('referrals').orderBy('at', 'desc').limit(100).get(),
      loadQuota(db),
    ])
    const nameOf = (d: FirebaseFirestore.DocumentSnapshot) =>
      [d.get('firstName') ?? d.get('displayName'), d.get('lastName')].filter(Boolean).join(' ') || String(d.get('email') ?? d.id)
    const names = new Map<string, string>()
    const rows = []
    for (const d of board.docs) {
      if (d.get('demo') === true) continue
      names.set(d.id, nameOf(d))
      const code = (d.get('refCode') as string | undefined) ?? await codeFor(db, d.id).catch(() => '')
      rows.push({ uid: d.id, name: nameOf(d), role: d.get('level') === 'admin' ? 'Admin' : 'E-board', code, link: code ? linkOf(code) : '', ...progressOf(Number(d.get('referralCount') ?? 0), quota) })
    }
    rows.sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
    const others = top.docs.filter(d => !names.has(d.id) && Number(d.get('referralCount') ?? 0) > 0 && d.get('demo') !== true)
      .map(d => { names.set(d.id, nameOf(d)); return { uid: d.id, name: nameOf(d), count: Number(d.get('referralCount') ?? 0) } })
    return {
      quota, board: rows, others,
      recent: recent.docs.map(d => ({
        name: String(d.get('name') || 'New member'), by: names.get(String(d.get('by'))) ?? 'A member', code: String(d.get('code') ?? ''),
        at: (d.get('at') as Timestamp).toMillis(), guest: d.get('accountType') === 'guest',
      })),
    }
  })
}

export async function PATCH(req: Request) {
  return handle(async () => {
    const t = await requireAdmin(req)
    const q = Number((await readJson(req)).quota)
    if (!Number.isInteger(q) || q < 0 || q > 1000) throw new HttpError(400, 'Pick a whole number from 0 to 1000.')
    await quotaDoc(adminDb()).set({ quota: q, updatedAt: Timestamp.now(), updatedBy: t.uid }, { merge: true })
    return { ok: true, quota: q }
  })
}
