import { adminDb } from '@/lib/server/admin'
import { handle, requireMember } from '@/lib/server/http'

export const runtime = 'nodejs'

// The flip counter: how many reactions your shows have had (recorded shows, from other listeners). { total, shows: [{ id, title, n }] }
export async function GET(req: Request) {
  return handle(async () => {
    const t = await requireMember(req)
    const db = adminDb()
    const [u, eps] = await Promise.all([
      db.collection('users').doc(t.uid).get(),
      db.collection('episodes').where('hostUids', 'array-contains', t.uid).limit(100).get(),
    ])
    const rx = eps.empty ? [] : await db.getAll(...eps.docs.map(d => db.collection('episodeRx').doc(d.id)), { fieldMask: ['counts'] })
    const shows = eps.docs.map((d, i) => ({
      id: d.id, title: String(d.get('title') ?? ''),
      n: Object.values((rx[i]?.get('counts') as Record<string, number> | undefined) ?? {}).reduce((a, b) => a + (Number(b) || 0), 0),
    })).filter(s => s.n > 0).sort((a, b) => b.n - a.n)
    return { total: Number(u.get('showReactions') ?? 0), shows }
  }, { 'Cache-Control': 'private, no-store' })
}
