import { adminDb } from '@/lib/server/admin'
import { HttpError, handle, requireUser } from '@/lib/server/http'
import { accessOf } from '@/lib/server/access'
import { requestDataExport } from '@/lib/server/dataExport'

export const runtime = 'nodejs'

// "Download my data": POST (no body) -> { ok, email }. Builds the file, keeps it 30 days and emails a private link to the account email.
// One request per day (429, BR-ACC-030). Needs a sign-in from the last 10 minutes, like Delete account, so a borrowed phone can not ask for it.
export async function POST(req: Request) {
  return handle(async () => {
    const t = await requireUser(req)
    if ((await accessOf(t)).demo) return { ok: true, email: t.email ?? '' } // the Apple reviewer account has nothing to export
    if (!t.email) throw new HttpError(400, 'Your account has no email to send the file to.')
    if (!t.auth_time || t.auth_time < Date.now() / 1000 - 600) throw new HttpError(401, 'Please sign in again to download your data.')
    const db = adminDb()
    const first = String((await db.collection('users').doc(t.uid).get()).get('firstName') ?? '')
    return { ok: true, email: await requestDataExport(db, t.uid, t.email, first) }
  }, { 'Cache-Control': 'no-store' })
}
