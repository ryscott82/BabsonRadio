import { adminDb } from '@/lib/server/admin'
import { HttpError, handle, readJson, requireUser, str } from '@/lib/server/http'
import { joinDisplay } from '@/lib/server/displays'

export const runtime = 'nodejs'

// "I am at this screen." Counted once per person per screen per day, and in today's listeners. Anyone signed in (guests too). Returns { name, hereToday }.
export async function POST(req: Request) {
  return handle(async () => {
    const t = await requireUser(req)
    const b = await readJson(req)
    const d = await joinDisplay(adminDb(), str(b.id, 12), t.uid)
    if (!d) throw new HttpError(404, 'That screen was not found.')
    return { name: d.name, hereToday: d.hereToday }
  })
}
