import { Page, Tile } from '@/components/paper/kit'
import type { PortalLink } from '@/lib/portals'
import type { ReactNode } from 'react'

/** A section page: big cards, one per place you can go. Anything extra (a finder, a note) goes above. */
export default function Section({ title, sub, links, children }: { title: string; sub?: string; links: PortalLink[]; children?: ReactNode }) {
  return (
    <Page title={title} sub={sub}>
      {children}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {links.map((l, i) => <Tile key={l.href} href={l.href} title={l.title} text={l.text} tone={i === 0 && !children ? 'green' : 'white'} />)}
      </div>
    </Page>
  )
}
