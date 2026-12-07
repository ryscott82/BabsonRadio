'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, type ReactNode } from 'react'
import { useAuth } from '@/contexts/AuthContext'
import { PORTAL_HREF, PORTAL_NAME, canOpenPortal, menuOf, type Portal } from '@/lib/portals'

/** The left menu for the E-board and BabsonARTS portals: a short list of backend pages, grouped, and the way back to the site. Hidden for anyone who may not be here. */
export default function PortalShell({ portal, children }: { portal: Exclude<Portal, 'admin'>; children: ReactNode }) {
  const { user, level, loading, isBabson } = useAuth()
  const path = usePathname()
  const router = useRouter()
  const allowed = !!user && isBabson && canOpenPortal(level, portal)
  useEffect(() => { if (!loading && !allowed) router.replace(user ? '/' : '/auth') }, [loading, allowed, user, router])
  if (loading || !allowed) return <div className="min-h-[60vh]" />
  const groups = menuOf(portal)
  const home = PORTAL_HREF[portal]
  const on = (href: string) => (href === home ? path === home : path === href || path.startsWith(`${href}/`))
  return (
    <div className="grid lg:grid-cols-[260px_minmax(0,1fr)] items-start">
      <aside className="ops-side lg:self-stretch border-b lg:border-b-0 border-white/30">
        <nav aria-label={`${PORTAL_NAME[portal]} pages`} className="lg:sticky lg:top-0 lg:max-h-screen lg:overflow-y-auto py-4 lg:py-5 space-y-3">
          <h2 className="px-4 text-2xl font-light">{PORTAL_NAME[portal]}</h2>
          <Link href={home} aria-current={on(home) ? 'page' : undefined} className="ops-navitem lg:w-full">Overview</Link>
          {groups.map(g => (
            <div key={g.title}>
              <p className="px-4 pt-2 pb-1 text-base opacity-80">{g.title}</p>
              <ul>{g.links.map(l => <li key={l.href}><Link href={l.href} aria-current={on(l.href) ? 'page' : undefined} className="ops-navitem lg:w-full">{l.title}</Link></li>)}</ul>
            </div>
          ))}
          <Link href="/" className="ops-navitem lg:w-full lg:mt-3 lg:border-t border-white/30">Back to site</Link>
        </nav>
      </aside>
      <div className="min-w-0">{children}</div>
    </div>
  )
}
