'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useStackedTables } from './useStackedTables'
import { useAuth } from '@/contexts/AuthContext'
import { ARTS_NAV, DEVELOPER_NAV, EBOARD_NAV, PORTAL_HREF, PORTAL_TITLE, activeNav, canOpenPortal, type NavItem, type Portal } from '@/lib/portals'
import { roleLabel } from '@/lib/roleLabel'

/**
 * The frame for the E-board and BabsonARTS pages: a green title bar, one short menu, and the way back to the site.
 * Both portals share this one paper look. Admins get one more item, Developer settings, and a link to the BabsonARTS portal.
 */
export default function PortalShell({ portal, children, notice }: { portal: Exclude<Portal, 'admin'>; children: ReactNode; notice?: ReactNode }) {
  const { user, level, loading, isBabson, isAdmin, userDoc } = useAuth()
  const path = usePathname()
  const router = useRouter()
  // the phone menu is open for the page it was opened on, so it folds away by itself when you go somewhere
  const body = useRef<HTMLDivElement>(null)
  useStackedTables(body)
  const [openAt, setOpenAt] = useState<string | null>(null)
  const menuOpen = openAt === path
  const allowed = !!user && isBabson && canOpenPortal(level, portal)
  useEffect(() => { if (!loading && !allowed) router.replace(user ? '/' : '/auth') }, [loading, allowed, user, router])
  if (loading || !allowed) return <div className="min-h-[60vh]" />

  const items: NavItem[] = portal === 'arts' ? ARTS_NAV : isAdmin ? [...EBOARD_NAV, DEVELOPER_NAV] : EBOARD_NAV
  const here = activeNav(items, path)
  const first = (userDoc?.firstName ?? userDoc?.displayName ?? '').trim()
  const link = (it: NavItem) => (
    <li key={it.href}>
      <Link href={it.href} aria-current={here === it.href ? 'page' : undefined}
        className={`pp ps-link flex items-center min-h-11 rounded-xl px-4 text-lg no-underline ${here === it.href ? 'ps-link-on' : ''}`}>{it.title}</Link>
    </li>
  )
  return (
    <div className="ps-root min-h-screen flex flex-col">
      <header className="flex flex-wrap items-center gap-x-3 gap-y-2 px-5 lg:px-10 min-h-[68px] py-2 ps-bar">
        {/* Babson Sound goes back to the website; the portal name goes to the portal home. No separate Back buttons. */}
        <Link href="/" className="pp ps-crumb text-2xl no-underline" style={{ fontFamily: 'Georgia, "Times New Roman", serif' }}>Babson Sound</Link>
        <Link href={PORTAL_HREF[portal]} aria-current={path === PORTAL_HREF[portal] ? 'page' : undefined} className="pp ps-crumb text-lg no-underline">
          {portal === 'arts' ? 'BabsonARTS' : 'E-board'}
        </Link>
        <span className="flex-1" />
        {first && <span className="ps-chip text-base rounded-full px-4 py-1.5">{first}, {roleLabel(level)}</span>}
      </header>
      {/* A notice for the whole portal (the admin server-time banner) sits under the title bar, never above it */}
      {notice}
      <div className="ps-grid flex-1 grid content-start lg:content-stretch lg:grid-cols-[240px_minmax(0,1fr)] items-start">
        <aside className="ps-side border-b lg:border-b-0 lg:border-r lg:self-stretch">
          <nav aria-label={`${portal === 'arts' ? PORTAL_TITLE.arts : 'E-board'} menu`} className="p-4 lg:p-5 lg:sticky lg:top-0">
            {/* On a phone the menu folds away so the page itself starts near the top */}
            <button type="button" className="pp lg:hidden w-full min-h-11 rounded-xl px-4 text-lg text-left ps-menu-btn border flex items-center justify-between" aria-expanded={menuOpen} onClick={() => setOpenAt(menuOpen ? null : path)}>
              <span>Menu: {items.find(i => i.href === here)?.title ?? 'Pages'}</span><span aria-hidden="true">{menuOpen ? '−' : '+'}</span>
            </button>
            <div className={`${menuOpen ? 'block' : 'hidden'} lg:block mt-3 lg:mt-0 space-y-4`}>
              <ul className="ps-list flex flex-wrap lg:flex-col gap-1">{items.map(link)}</ul>
              {isAdmin && portal === 'eboard' && (
                <ul className="ps-sep border-t pt-3">{link({ href: PORTAL_HREF.arts, title: PORTAL_TITLE.arts })}</ul>
              )}
              {isAdmin && portal === 'arts' && (
                <ul className="ps-sep border-t pt-3">{link({ href: PORTAL_HREF.eboard, title: 'E-board pages' })}</ul>
              )}
            </div>
          </nav>
        </aside>
        <div ref={body} className="min-w-0">{children}</div>
      </div>
    </div>
  )
}
