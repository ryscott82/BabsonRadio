import { adminDb } from '@/lib/server/admin'
import { HttpError, handle, readJson, requireMember, str } from '@/lib/server/http'
import { getDisplay, saveDisplay } from '@/lib/server/displays'
import { validDisplayId } from '@/lib/displays'

export const runtime = 'nodejs'

// Name a screen: { name } makes a new one, { name, id } renames one you made. Members only, so strangers cannot fill the list. Returns { id, name }.
export async function POST(req: Request) {
  return handle(async () => {
    const t = await requireMember(req)
    const b = await readJson(req)
    const id = str(b.id, 12)
    try { return await saveDisplay(adminDb(), t.uid, b.name, id || undefined) }
    catch (e) { throw new HttpError(400, e instanceof Error ? e.message : 'Could not save the screen.') }
  })
}

// A screen's name and how many are here today. Public (a scan lands here before anyone signs in). The edge keeps it for 15 s.
export async function GET(req: Request) {
  const id = new URL(req.url).searchParams.get('id') ?? ''
  return handle(async () => {
    if (!validDisplayId(id)) throw new HttpError(404, 'That screen was not found.')
    const d = await getDisplay(adminDb(), id)
    if (!d) throw new HttpError(404, 'That screen was not found.')
    return { id, name: d.name, hereToday: d.hereToday }
  }, { 'Cache-Control': 'public, s-maxage=15, stale-while-revalidate=30' })
}
