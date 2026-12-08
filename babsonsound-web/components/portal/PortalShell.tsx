'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, type ReactNode } from 'react'
import { useAuth } from '@/contexts/AuthContext'
import { PORTAL_HREF, PORTAL_TITLE, canOpenPortal, menuOf, type Portal } from '@/lib/portals'
import { roleLabel } from '@/lib/roleLabel'

/**
 * The frame for the E-board and BabsonARTS pages: a green title bar, a short menu of pages grouped in plain words, and the way back to the site.
 * Both portals share this one paper look. Admins also see a link to Developer settings (the dense console) and to the other portal.
 */
export default function PortalShell({ portal, children }: { portal: Exclude<Portal, 'admin'>; children: ReactNode }) {
  const { user, level, loading, isBabson, isAdmin, userDoc } = useAuth()
  const path = usePathname()
  const router = useRouter()
  const allowed = !!user && isBabson && canOpenPortal(level, portal)
  useEffect(() => { if (!loading && !allowed) router.replace(user ? '/' : '/auth') }, [loading, allowed, user, router])
  if (loading || !allowed) return <div className="min-h-[60vh]" />
  const groups = menuOf(portal)
  const home = PORTAL_HREF[portal]
  const on = (href: string) => (href === home ? path === home : path === href || path.startsWith(`${href}/`))
  const first = (userDoc?.firstName ?? userDoc?.displayName ?? '').trim()
  const other: Exclude<Portal, 'admin'> = portal === 'eboard' ? 'arts' : 'eboard'
  return (
    <div className="min-h-screen flex flex-col">
      <header className="ops-portal-bar flex flex-wrap items-center gap-x-6 gap-y-2 px-5 lg:px-10 min-h-[68px] py-2">
        <Link href={home} className="text-2xl" style={{ fontFamily: 'Georgia, serif' }}>{PORTAL_TITLE[portal]}</Link>
        <span className="flex-1" />
        {first && <span className="text-base rounded-full bg-[#f6f1e6] text-[#0f5233] px-4 py-1.5">{first}, {roleLabel(level)}</span>}
        <Link href="/" className="text-base">Back to site</Link>
      </header>
      <div className="grid lg:grid-cols-[250px_minmax(0,1fr)] items-start flex-1">
        <aside className="ops-side lg:self-stretch border-b lg:border-b-0">
          <nav aria-label={`${PORTAL_TITLE[portal]} pages`} className="lg:sticky lg:top-0 lg:max-h-screen lg:overflow-y-auto py-4 lg:py-5 space-y-3">
            <Link href={home} aria-current={on(home) ? 'page' : undefined} className="ops-navitem">{portal === 'eboard' ? 'Today' : 'Home'}</Link>
            {groups.map(g => (
              <div key={g.title}>
                <p className="px-6 pt-2 pb-1 text-base opacity-70">{g.title}</p>
                <ul>{g.links.map(l => <li key={l.href}><Link href={l.href} aria-current={on(l.href) ? 'page' : undefined} className="ops-navitem">{l.title}</Link></li>)}</ul>
              </div>
            ))}
            {isAdmin && (
              <div className="pt-3 mt-2 border-t border-white/30">
                <p className="px-6 pb-1 text-base opacity-70">Admin</p>
                <Link href={PORTAL_HREF[other]} className="ops-navitem">{other === 'arts' ? PORTAL_TITLE.arts : 'E-board pages'}</Link>
                <Link href="/admin" className="ops-navitem">Developer settings</Link>
              </div>
            )}
          </nav>
        </aside>
        <div className="min-w-0">{children}</div>
      </div>
    </div>
  )
}
