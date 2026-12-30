import { adminDb } from '@/lib/server/admin'
import { handle, readJson, requireUser } from '@/lib/server/http'
import { claimReferral } from '@/lib/server/referrals'
import { REF_COOKIE } from '@/lib/referrals'

export const runtime = 'nodejs'

// Called once after sign-in while the invite cookie is set (or with { code } from the apps). Credits a new account to the invite it came from.
export async function POST(req: Request) {
  return handle(async () => {
    const t = await requireUser(req)
    const b = await readJson(req).catch(() => ({} as Record<string, unknown>))
    const fromCookie = (req.headers.get('cookie') ?? '').split(/;\s*/).find(c => c.startsWith(`${REF_COOKIE}=`))?.slice(REF_COOKIE.length + 1)
    const counted = await claimReferral(adminDb(), t.uid, b.code ?? fromCookie)
    return { ok: true, counted }
  }, { 'Set-Cookie': `${REF_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax; Secure` })
}
