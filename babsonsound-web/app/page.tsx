import RoomHome from '@/components/room/RoomHome'
import { roomShows } from '@/components/room/roomShows'
import { getShows } from '@/lib/firestore'

export const revalidate = 60 // re-fetch data every 60 seconds

/** Home: the listening room (components/room). Wide windows get the bookshelf, phones and tablets the one-column version. */
export default async function HomePage() {
  const shows = await getShows()
  return <><h1 className="sr-only">Babson Sound: student radio at Babson College</h1><RoomHome shows={roomShows(shows)} /></>
}
