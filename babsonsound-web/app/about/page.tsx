import type { Metadata } from 'next'
import Link from 'next/link'
import ContactEmail from '@/components/ContactEmail'
import { INSTAGRAM_URL } from '@/lib/links'
import Rich from '@/components/Rich'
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

function Section({ title, items }: { title: string; items: string[] }) {
  return (
    <section className="space-y-3">
      <h2 className="font-display text-br-dk-text text-3xl">{title}</h2>
      <ul className="text-lg text-br-dk-text space-y-2">
        {items.map((l, i) => l.startsWith('~')
          ? <li key={i} className="text-base text-br-dk-sub"><Rich text={l.replace(/^~\s*/, '')} /></li>
          : <li key={i}><Rich text={l} /></li>)}
      </ul>
    </section>
  )
}

export default async function AboutPage() {
  const [t, shows] = await Promise.all([loadSiteText(), getShows()])
  const a = 'text-br-gold underline underline-offset-4'
  const room = {
    title: txt(t, 'about.title'), subtitle: txt(t, 'about.subtitle'), contactTitle: txt(t, 'about.contact.title'),
    sections: (['what', 'listen', 'host', 'sound'] as const).map(k => ({ title: txt(t, `about.${k}.title`), items: lines(t, `about.${k}.items`) })),
  }
  // Wide windows get the listening room; phones and small windows get the page below (components/room/room.css).
  return (
    <>
    <RoomAbout shows={roomShows(shows)} text={room} />
    <div className="max-w-2xl mx-auto px-4 py-10 space-y-10 room-fallback">
      <div>
        <h1 className="font-display text-br-dk-text text-5xl sm:text-6xl">{txt(t, 'about.title')}</h1>
        <p className="text-xl text-br-dk-sub mt-3">{txt(t, 'about.subtitle')}</p>
      </div>

      <Section title={txt(t, 'about.what.title')} items={lines(t, 'about.what.items')} />
      <Section title={txt(t, 'about.listen.title')} items={lines(t, 'about.listen.items')} />
      <Section title={txt(t, 'about.host.title')} items={lines(t, 'about.host.items')} />
      <Section title={txt(t, 'about.sound.title')} items={lines(t, 'about.sound.items')} />

      <section className="space-y-3">
        <h2 className="font-display text-br-dk-text text-3xl">{txt(t, 'about.contact.title')}</h2>
        <ul className="text-lg text-br-dk-text space-y-2">
          <li><ContactEmail className={a} /></li>
          {INSTAGRAM_URL && <li><a href={INSTAGRAM_URL} target="_blank" rel="noopener noreferrer" className={a}>Instagram</a></li>}
          <li className="text-base"><Link href="/terms" className={a}>Terms</Link> · <Link href="/privacy" className={a}>Privacy</Link> · <Link href="/support" className={a}>Support</Link></li>
        </ul>
      </section>
    </div>
    </>
  )
}
