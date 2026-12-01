import { adminDb } from '@/lib/server/admin'
import { handle } from '@/lib/server/http'
import { soundEvents } from '@/lib/server/soundEvents'

export const runtime = 'nodejs'

// Babson Sound events for the Events page: ours and Belong's, duplicates shown once, soonest first. Public.
// { events: [{ id, title, startAt, endAt, place, details, source: 'club' | 'belong', belongUrl? }] }
export async function GET() {
  return handle(async () => ({ events: await soundEvents(adminDb()) }), { 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600' })
}
