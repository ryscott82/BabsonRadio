import { HttpError, handle, readJson, requirePeopleStaff, str } from '@/lib/server/http'
import { loadSettings, patchSettings } from '@/lib/server/adminSettings'

export const runtime = 'nodejs'

// The studio quiet hours, for the E-board, BabsonARTS and Admins. It changes only the one value `studio.quiet` (members see a warning; nothing is blocked),
// so it cannot touch any other setting. Saves go through the same checks and the same history as the Admin settings.
const KEY = 'studio.quiet'

export async function GET(req: Request) {
  return handle(async () => {
    await requirePeopleStaff(req)
    const row = (await loadSettings()).find(r => r.key === KEY)
    return { value: String(row?.value ?? ''), default: String(row?.default ?? ''), changed: !!row?.changed, changedAt: row?.changedAt ?? null, changedBy: row?.changedBy ?? null }
  }, { 'Cache-Control': 'private, no-store' })
}

// { value: 'Mon-Fri 10-16:30; Mon-Fri 23-7; Sat-Sun 2-8' }, or { reset: true } to go back to the default.
export async function PATCH(req: Request) {
  return handle(async () => {
    const t = await requirePeopleStaff(req)
    const b = await readJson(req)
    const next = b.reset === true ? null : str(b.value, 300)
    if (next === '') throw new HttpError(400, 'Write the quiet hours, like "Mon-Fri 10-16:30; Sat-Sun 2-8".')
    try { await patchSettings({ [KEY]: next }, t.uid, t.email ?? t.uid) } catch (e) {
      if ((e as { status?: number }).status === 400) throw new HttpError(400, (e as Error).message)
      throw e
    }
    return { ok: true }
  })
}
