import type { Metadata } from 'next'
import { loadSiteText } from '@/lib/server/siteText'
import { lines, txt } from '@/lib/siteText'
import RoomAbout from '@/components/room/RoomAbout'
import { roomShows } from '@/components/room/roomShows'
import { getShows } from '@/lib/firestore'

export const metadata: Metadata = {
  title: 'About us | Babson Radio',
  description: 'Babson Radio is the first all-internet radio station in the United States, run by students at Babson College since 1998 and made by Babson Sound.',
}

export const revalidate = 60 // admins can change these words (Settings > Page text); the page picks them up within a minute

export default async function AboutPage() {
  const [t, shows] = await Promise.all([loadSiteText(), getShows()])
  const room = {
    title: txt(t, 'about.title'), subtitle: txt(t, 'about.subtitle'), contactTitle: txt(t, 'about.contact.title'),
    sections: (['what', 'listen', 'host', 'sound'] as const).map(k => ({ title: txt(t, `about.${k}.title`), items: lines(t, `about.${k}.items`) })),
  }
  return <RoomAbout shows={roomShows(shows)} text={room} />
}
