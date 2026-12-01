import type { Metadata } from 'next'
import RoomEvents from '@/components/room/RoomEvents'
import { roomShows } from '@/components/room/roomShows'
import { getShows } from '@/lib/firestore'
import { adminDb } from '@/lib/server/admin'
import { soundEvents } from '@/lib/server/soundEvents'
import type { SoundEvent } from '@/lib/soundEvents'

export const metadata: Metadata = {
  title: 'Events | Babson Radio',
  description: 'Babson Sound and Babson Radio events: learn to DJ, pub sets, live production and more. Subscribe to the calendar and never miss one.',
}

export const revalidate = 300

/** Events: the club's cork board in the listening room. The E-board and admins add events right on the page. */
export default async function EventsPage() {
  const [shows, events] = await Promise.all([
    getShows(),
    soundEvents(adminDb()).catch((e: unknown): SoundEvent[] | null => { console.error('[events page]', e instanceof Error ? e.message : e); return null }),
  ])
  return <RoomEvents shows={roomShows(shows)} initial={events} />
}
