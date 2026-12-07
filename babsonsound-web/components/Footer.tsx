'use client'

import { usePathname } from 'next/navigation'
import { FooterPlate } from '@/components/room/RoomShell'

/** The footer: the aluminum plate on the walnut base, as in the listening room. */
export default function Footer() {
  const path = usePathname()
  if (path === '/coming-soon' || path.startsWith('/admin') || path.startsWith('/eboard') || path.startsWith('/arts') || path.startsWith('/booth')) return null
  return <footer className="room sitefoot"><FooterPlate flow /></footer>
}
