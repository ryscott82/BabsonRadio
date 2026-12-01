import { adminDb } from '@/lib/server/admin'
import { handle } from '@/lib/server/http'
import { leaderboard } from '@/lib/server/trivia'

export const runtime = 'nodejs'

// This week's top 10. Public; the edge keeps it for 30 s.
export async function GET() {
  return handle(async () => ({ leaders: await leaderboard(adminDb()) }), { 'Cache-Control': 'public, s-maxage=30, stale-while-revalidate=60' })
}
