import { NextResponse } from 'next/server'
import { loadAppConfig } from '@/lib/server/appConfig'

export const runtime = 'nodejs'

// The phone apps' remote settings (iOS and Android). Public, the same for everyone, so the edge keeps it 60 s. Sent with an ETag (the rev),
// so an app that already has the current copy gets a 304. Query: ?platform=ios|android&v=<build> are accepted but do not change the reply:
// the apps compare their own build with update.minVersion. Admin > Expert settings > "Apps: ..." changes it. Never put per-person data here.
export async function GET(req: Request) {
  const reply = await loadAppConfig()
  const etag = `W/"app-config-${reply.rev}"`
  const headers = { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300', ETag: etag }
  if (req.headers.get('if-none-match') === etag) return new NextResponse(null, { status: 304, headers })
  return NextResponse.json(reply, { headers })
}
