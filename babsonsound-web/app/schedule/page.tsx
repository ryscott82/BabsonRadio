import RoomSchedule from '@/components/room/RoomSchedule'
import { roomShows } from '@/components/room/roomShows'
import { getShows } from '@/lib/firestore'

export const revalidate = 120

/** Schedule: the wall calendar in the listening room (wide windows), or the next two weeks day by day (phones and tablets). */
export default async function SchedulePage() {
  return <RoomSchedule shows={roomShows(await getShows())} />
}
