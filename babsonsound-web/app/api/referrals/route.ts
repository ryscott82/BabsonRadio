import { adminDb } from '@/lib/server/admin'
import { handle, readJson, requireUser } from '@/lib/server/http'
import { mySummary, setCustomCode } from '@/lib/server/referrals'

export const runtime = 'nodejs'

// Your invite link: GET shows it (making it the first time) with how many joined from it; POST { code } picks a custom one.
export async function GET(req: Request) {
  return handle(async () => mySummary(adminDb(), (await requireUser(req)).uid))
}

export async function POST(req: Request) {
  return handle(async () => {
    const t = await requireUser(req)
    const b = await readJson(req)
    await setCustomCode(adminDb(), t.uid, b.code)
    return mySummary(adminDb(), t.uid)
  })
}
