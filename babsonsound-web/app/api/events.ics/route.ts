import { adminDb } from '@/lib/server/admin'
import { soundEvents } from '@/lib/server/soundEvents'
import { eventsIcs } from '@/lib/soundEvents'

export const runtime = 'nodejs'

// The Babson Sound events calendar to subscribe to: https://babsonradio.com/api/events.ics. Our events and Belong's, no radio shows.
// Calendar apps check it every few hours, so new events show up on their own.
export async function GET() {
  try {
    return new Response(eventsIcs(await soundEvents(adminDb())), {
      headers: {
        'Content-Type': 'text/calendar; charset=utf-8',
        'Content-Disposition': 'inline; filename="babson-sound-events.ics"',
        'Cache-Control': 'public, s-maxage=600, stale-while-revalidate=3600',
      },
    })
  } catch (e) {
    console.error('[events.ics]', e)
    return new Response('The events calendar is unavailable right now.', { status: 503 })
  }
}
