import type { Metadata } from 'next'
import RoomDesk from '@/components/room/RoomDesk'

export const metadata: Metadata = {
  title: 'Members | Babson Radio',
  description: 'Book the studio, host a show, studio rules and resources for Babson Radio members.',
}

/** Members: the studio desk. The scheduler is on the computer screen; the pass, rules, resources and the damage report are on the wall. */
export default function MembersPage() {
  return <RoomDesk />
}
