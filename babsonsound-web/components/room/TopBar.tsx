'use client'

import './room.css'
import './column.css'
import { useEffect, useState, type CSSProperties } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useAuth } from '@/contexts/AuthContext'
import { signOut } from '@/lib/auth'
import { LINKS } from '@/lib/links'
import { PROFILE_SETTINGS_HREF, activeHref, linksFor, profileMenu } from '@/lib/siteNav'
import { DESK_TAB_EVENT } from '@/lib/deskTab'
import { avatarHex } from '@/lib/profile'
import { useLiveBundle } from '@/lib/liveStore'
import { flipTheme } from '@/components/ThemeToggle'
import { enterFull } from '@/lib/fullView'
import { click } from './sound'

const BEAVER = '/beaver.png'

/** Evening is the site's dark look. */
export function useEveningTheme(): boolean {
  const [dark, setDark] = useState(false)
  useEffect(() => {
    const read = () => {
      const a = document.documentElement.getAttribute('data-theme')
      setDark(a === 'dark' || (a !== 'light' && window.matchMedia('(prefers-color-scheme: dark)').matches))
    }
    queueMicrotask(read)
    window.addEventListener('br:theme', read)
    return () => window.removeEventListener('br:theme', read)
  }, [])
  return dark
}

/**
 * The walnut top bar: the name plate, the page cards in their holders (tablets and up; phones get a menu button), Host a show and
 * Join Babson Sound (wide windows), and your profile. `fixed` is the bar on the site's other pages; the room's column pages use it sticky.
 */
export default function TopBar({ fixed = false }: { fixed?: boolean }) {
  const { user, userDoc, isAdmin, isDirector, isArts, isBabson, isGuest } = useAuth()
  const pathname = usePathname()
  const [menu, setMenu] = useState(false)
  const [profile, setProfile] = useState(false)
  const dark = useEveningTheme()
  const live = useLiveBundle({ shared: false, sections: user && isBabson ? ['host'] : [] })
  const hosting = !!user && isBabson && !isGuest && !!live.me?.host?.hosting
  const links = linksFor({ isGuest, hosting, arts: isArts }).map(l => (l.href === '/' ? { ...l, label: 'Home' } : l))
  const pm = profileMenu({ isStudent: isBabson, isGuest, staff: isAdmin || isDirector, staffHref: '/eboard', staffLabel: isAdmin ? 'Settings' : 'E-board' })
  const canHost = isBabson && !isGuest
  const initials = (() => {
    const first = (userDoc?.firstName ?? userDoc?.displayName ?? user?.displayName ?? user?.email ?? 'U').trim()
    const last = (userDoc?.lastName ?? '').trim()
    return ((first[0] ?? 'U') + (last[0] ?? '')).toUpperCase()
  })()
  const color = avatarHex(typeof userDoc?.avatarColor === 'string' ? userDoc.avatarColor : undefined)
  useEffect(() => { queueMicrotask(() => { setMenu(false); setProfile(false) }) }, [pathname])
  useEffect(() => {
    if (!menu && !profile) return
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { setMenu(false); setProfile(false) } }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [menu, profile])
  const lights = dark ? 'Turn the lights up' : 'Dim the lights'
  return (
    <>
      <header className={`room tbar${fixed ? ' fixed hw-bar' : ''}`}>
        <Link href="/" className="plaque alu" aria-label="Babson Radio, home">
          <span className="screw" style={{ left: 4, top: 4 }} /><span className="screw" style={{ left: 4, bottom: 4, '--sr': '100deg' } as CSSProperties} />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={BEAVER} alt="" />Babson Radio
        </Link>
        <nav aria-label="Pages">
          {links.map(l => {
            const on = activeHref(pathname, l.href)
            return <Link key={l.href} href={l.href} className={`holder alu${on ? ' on' : ''}`} aria-current={on ? 'page' : undefined}><span>{l.label}</span></Link>
          })}
        </nav>
        <button type="button" className="burger alu" aria-label="Menu" aria-expanded={menu} onClick={() => { click('switch'); setMenu(m => !m); setProfile(false) }}>
          <span><i /><i /><i /></span>
        </button>
        <div className="right">
          <button type="button" className="holder alu lightsk" aria-label="Full screen" title="Full screen (for a big screen, with a QR code to join)" onClick={() => { click('switch'); enterFull() }}>
            <span><svg width="16" height="16" viewBox="0 0 24 24" aria-hidden fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" /></svg></span>
          </button>
          <button type="button" className="holder alu lightsk" aria-label={lights} title={lights} onClick={() => { click('switch'); flipTheme() }}>
            <span><svg width="16" height="16" viewBox="0 0 24 24" aria-hidden fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">{dark
              ? <><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></>
              : <path d="M21 12.8A9 9 0 1111.2 3a7 7 0 009.8 9.8z" />}</svg></span>
          </button>
          {canHost && <Link href="/profile?host=1" className="holder alu wide-only"><span>Host a show</span></Link>}
          <a href={LINKS.join} target="_blank" rel="noopener noreferrer" className="holder alu wide-only"><span>Join Babson Sound</span></a>
          {user ? (
            <button type="button" className="avatar" style={{ '--c': color } as CSSProperties} aria-label="Profile menu" aria-expanded={profile}
                    onClick={() => { click('switch'); setProfile(p => !p); setMenu(false) }}>{initials}</button>
          ) : (
            <Link href="/auth" className="holder alu"><span>Sign in</span></Link>
          )}
          {profile && (
            <div className="pmenu" role="menu" style={{ top: 48 }}>
              {pm.map(m => <Link key={m.href} href={m.href} role="menuitem" onClick={() => { if (m.href === PROFILE_SETTINGS_HREF) window.dispatchEvent(new CustomEvent(DESK_TAB_EVENT, { detail: 'account' })) }}>{m.label}</Link>)}
              <hr />
              <button type="button" role="menuitem" onClick={() => { setProfile(false); void signOut() }}>Log Out</button>
            </div>
          )}
        </div>
      </header>
      {(menu || profile) && <button type="button" className="tbar-scrim" aria-label="Close the menu" onClick={() => { setMenu(false); setProfile(false) }} />}
      {menu && (
        <div className="room tdrawer" role="menu" aria-label="Pages">
          {links.map(l => <Link key={l.href} href={l.href} role="menuitem" className={`holder alu${activeHref(pathname, l.href) ? ' on' : ''}`}><span>{l.label}</span></Link>)}
          {canHost && <Link href="/profile?host=1" role="menuitem" className="holder alu"><span>Host a show</span></Link>}
          <a href={LINKS.join} target="_blank" rel="noopener noreferrer" role="menuitem" className="holder alu"><span>Join Babson Sound</span></a>
          <button type="button" role="menuitem" className="holder alu" onClick={() => { click('switch'); flipTheme() }}><span>{lights}</span></button>
        </div>
      )}
    </>
  )
}
