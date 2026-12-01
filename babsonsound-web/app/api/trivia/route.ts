import { adminDb } from '@/lib/server/admin'
import { handle } from '@/lib/server/http'
import { currentTrivia } from '@/lib/server/trivia'

export const runtime = 'nodejs'

// The question on now (the answer only once the reveal starts). Same for everybody, so the edge keeps it for 3 s.
export async function GET() {
  return handle(async () => ({ now: Date.now(), trivia: await currentTrivia(adminDb()) }), { 'Cache-Control': 'public, s-maxage=3, stale-while-revalidate=5' })
}
