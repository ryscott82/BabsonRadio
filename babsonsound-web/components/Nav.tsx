'use client'

import { usePathname } from 'next/navigation'
import TopBar from '@/components/room/TopBar'

/** The site's top bar: the walnut bar of the listening room (components/room/TopBar.tsx). Room pages draw their own; admin and the booth have none. */
export default function Nav() {
  const pathname = usePathname()
  if (pathname === '/coming-soon' || pathname.startsWith('/admin') || pathname.startsWith('/eboard') || pathname.startsWith('/arts') || pathname.startsWith('/booth')) return null
  return <TopBar fixed />
}
