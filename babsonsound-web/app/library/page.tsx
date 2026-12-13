import RoomLibrary from '@/components/room/RoomLibrary'
import { roomShows } from '@/components/room/roomShows'
import { getShows } from '@/lib/firestore'

export const revalidate = 120

/** Library: every show on the shelves of the listening room. /shows sends people here (next.config.ts), /shows/<name> pages are unchanged. */
export default async function LibraryPage() {
  return <><h1 className="sr-only">Library: every Babson Sound show</h1><RoomLibrary shows={roomShows(await getShows())} /></>
}
