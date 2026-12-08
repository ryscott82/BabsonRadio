'use client'

import Link from 'next/link'
import ImportantNotes from '@/components/portal/ImportantNotes'
import { ARTS_MENU } from '@/lib/portals'

/** The BabsonARTS home: every page of the portal as a card, with the important notes on top. */
export default function ArtsHome() {
  return (
    <div className="px-5 lg:px-8 py-6 space-y-6 max-w-5xl">
      <h1 className="text-4xl font-light leading-tight">BabsonARTS Radio Portal</h1>
      <p className="text-base">Everything for Babson Arts and Sound communications: who can do what, trainings, strikes and bans, histories, quiet hours and notes for the e-board.</p>
      <ImportantNotes href="/arts/notes" />
      {ARTS_MENU.map(g => (
        <section key={g.title} className="space-y-3" aria-label={g.title}>
          <h2 className="text-2xl font-light border-b border-white/30 pb-1">{g.title}</h2>
          <div className="grid sm:grid-cols-2 gap-x-6 gap-y-4">
            {g.links.map(l => (
              <Link key={l.href} href={l.href} className="ops-tile block p-2 -m-2">
                <span className="block text-2xl font-light leading-tight">{l.title}</span>
                <span className="block text-base leading-snug mt-1 opacity-95 max-w-[60ch]">{l.text}</span>
              </Link>
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}
