import type { Metadata } from 'next'
import RoomDesk from '@/components/room/RoomDesk'

export const metadata: Metadata = {
  title: 'Profile | Babson Radio',
  description: 'Book the studio, host a show, your recordings and your account settings.',
}

/** Your desk: bookings, recordings and account settings, on the studio computer. Members and Host a show now live here. */
export default function ProfilePage() {
  return <RoomDesk />
}
