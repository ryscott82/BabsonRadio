import { adminDb } from '@/lib/server/admin'
import { handle } from '@/lib/server/http'
import { readAudioLight } from '@/lib/server/audioLight'

export const runtime = 'nodejs'

// The site's EQ, overdrive and club-light tuning. Anyone can read it (no secrets in it); the edge keeps it a minute.
export async function GET() {
  return handle(async () => readAudioLight(adminDb()), { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300' })
}
