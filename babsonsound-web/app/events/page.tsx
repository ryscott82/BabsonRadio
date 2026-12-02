import type { Metadata } from 'next'
import RoomSchedule from '@/components/room/RoomSchedule'
import { roomShows } from '@/components/room/roomShows'
import { getShows } from '@/lib/firestore'
import { adminDb } from '@/lib/server/admin'
import { soundEvents } from '@/lib/server/soundEvents'
import type { SoundEvent } from '@/lib/soundEvents'

export const metadata: Metadata = {
  title: 'Events | Babson Radio',
  description: 'Babson Sound events and Babson Radio live shows on one calendar. Add it to your phone and never miss one.',
}

export const revalidate = 300

/** Events: the wall calendar with Babson Sound events and live shows (the old Schedule page). The E-board adds events right on the page. */
export default async function EventsPage() {
  const [shows, events] = await Promise.all([
    getShows(),
    soundEvents(adminDb()).catch((e: unknown): SoundEvent[] | null => { console.error('[events page]', e instanceof Error ? e.message : e); return null }),
  ])
  return <RoomSchedule shows={roomShows(shows)} initial={events} />
}
