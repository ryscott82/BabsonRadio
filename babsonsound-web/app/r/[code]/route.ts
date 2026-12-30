import { adminDb } from '@/lib/server/admin'
import { countClick } from '@/lib/server/referrals'
import { REF_COOKIE, REF_COOKIE_DAYS, cleanCode } from '@/lib/referrals'

export const runtime = 'nodejs'

// babsonradio.com/r/<code>: someone's invite link (lib/referrals.ts). Counts the click, remembers the code for 30 days in a cookie,
// and lands on the home page. Signing up (any way) within 7 days then credits the invite (/api/referrals/claim).
export async function GET(req: Request, ctx: { params: Promise<{ code: string }> }) {
  const code = cleanCode((await ctx.params).code)
  const home = new URL('/', req.url)
  const headers = new Headers({ Location: home.toString(), 'Cache-Control': 'no-store' })
  if (code) {
    const known = await countClick(adminDb(), code).catch(e => { console.error('[ref]', e); return false })
    if (known) headers.append('Set-Cookie', `${REF_COOKIE}=${code}; Path=/; Max-Age=${REF_COOKIE_DAYS * 86_400}; SameSite=Lax; Secure`)
  }
  return new Response(null, { status: 302, headers })
}
