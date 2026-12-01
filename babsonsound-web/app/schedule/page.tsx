import ScheduleList from './ScheduleList'
import { CALENDAR_URL } from '@/lib/links'
import HostShowCard from '@/components/HostShowCard'
import RoomSchedule from '@/components/room/RoomSchedule'
import { roomShows } from '@/components/room/roomShows'
import { getShows } from '@/lib/firestore'
import { NarrowOnly } from '@/lib/useRoomWide'

export const revalidate = 120

export default async function SchedulePage() {
  const shows = roomShows(await getShows())
  // Wide windows get the listening room; phones and small windows get the list below (components/room/room.css).
  return (
    <>
    <RoomSchedule shows={shows} />
    <div className="max-w-5xl mx-auto px-4 py-6 space-y-3 lg:space-y-2 fit room-fallback">
      <div className="flex items-center gap-4">
        <h1 className="font-display text-br-dk-text text-3xl shrink-0">Schedule</h1>
        <div className="flex-1 h-px bg-br-dk-border" />
        <HostShowCard compact />
      </div>
      <p className="text-base text-br-dk-sub">
        <a href={CALENDAR_URL.replace(/^https?:/, 'webcal:')} className="text-br-gold underline underline-offset-2">Subscribe to the Babson Radio calendar</a>
      </p>
      <NarrowOnly><ScheduleList /></NarrowOnly>
    </div>
    </>
  )
}
