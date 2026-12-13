'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useState, type ReactNode } from 'react'
import { useAuth } from '@/contexts/AuthContext'
import { ARTS_NAV, DEVELOPER_NAV, EBOARD_NAV, PORTAL_HREF, PORTAL_TITLE, activeNav, canOpenPortal, type NavItem, type Portal } from '@/lib/portals'
import { roleLabel } from '@/lib/roleLabel'

/**
 * The frame for the E-board and BabsonARTS pages: a green title bar, one short menu, and the way back to the site.
 * Both portals share this one paper look. Admins get one more item, Developer settings, and a link to the BabsonARTS portal.
 */
export default function PortalShell({ portal, children }: { portal: Exclude<Portal, 'admin'>; children: ReactNode }) {
  const { user, level, loading, isBabson, isAdmin, userDoc } = useAuth()
  const path = usePathname()
  const router = useRouter()
  // the phone menu is open for the page it was opened on, so it folds away by itself when you go somewhere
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
        className={`pp flex items-center min-h-11 rounded-xl px-4 text-lg no-underline ${here === it.href ? 'bg-[#0f5233] text-[#f6f1e6]' : 'text-[#1f2a24] hover:bg-[#e1d9c2]'}`}>{it.title}</Link>
    </li>
  )
  return (
    <div className="min-h-screen flex flex-col bg-[#f6f1e6] text-[#1f2a24]">
      <header className="flex flex-wrap items-center gap-x-6 gap-y-2 px-5 lg:px-10 min-h-[68px] py-2 bg-[#0f5233] text-[#f6f1e6]">
        <Link href={PORTAL_HREF[portal]} className="pp text-2xl no-underline text-[#f6f1e6]" style={{ fontFamily: 'Georgia, "Times New Roman", serif' }}>
          {portal === 'arts' ? PORTAL_TITLE.arts : 'Babson Sound'}
        </Link>
        {portal === 'eboard' && <span className="text-lg opacity-85">E-board</span>}
        <span className="flex-1" />
        {first && <span className="text-base rounded-full bg-[#f6f1e6] text-[#0f5233] px-4 py-1.5">{first}, {roleLabel(level)}</span>}
        <Link href="/" className="pp text-base text-[#f6f1e6] no-underline hover:underline">Back to site</Link>
      </header>
      <div className="flex-1 grid lg:grid-cols-[240px_minmax(0,1fr)] items-start">
        <aside className="bg-[#ece5d3] border-b lg:border-b-0 lg:border-r border-[#d9d0b8] lg:self-stretch">
          <nav aria-label={`${portal === 'arts' ? PORTAL_TITLE.arts : 'E-board'} menu`} className="p-4 lg:p-5 lg:sticky lg:top-0">
            {/* On a phone the menu folds away so the page itself starts near the top */}
            <button type="button" className="pp lg:hidden w-full min-h-11 rounded-xl px-4 text-lg text-left bg-[#f6f1e6] border border-[#d9d0b8] flex items-center justify-between" aria-expanded={menuOpen} onClick={() => setOpenAt(menuOpen ? null : path)}>
              <span>Menu: {items.find(i => i.href === here)?.title ?? 'Pages'}</span><span aria-hidden="true">{menuOpen ? '−' : '+'}</span>
            </button>
            <div className={`${menuOpen ? 'block' : 'hidden'} lg:block mt-3 lg:mt-0 space-y-4`}>
              <ul className="flex flex-wrap lg:flex-col gap-1">{items.map(link)}</ul>
              {isAdmin && portal === 'eboard' && (
                <ul className="border-t border-[#d9d0b8] pt-3">{link({ href: PORTAL_HREF.arts, title: PORTAL_TITLE.arts })}</ul>
              )}
              {isAdmin && portal === 'arts' && (
                <ul className="border-t border-[#d9d0b8] pt-3">{link({ href: PORTAL_HREF.eboard, title: 'E-board pages' })}</ul>
              )}
            </div>
          </nav>
        </aside>
        <div className="min-w-0">{children}</div>
      </div>
    </div>
  )
}
