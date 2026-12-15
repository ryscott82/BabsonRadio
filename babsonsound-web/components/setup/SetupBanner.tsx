'use client'

import { useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'
import { useAuth } from '@/contexts/AuthContext'
import { resendVerification } from '@/lib/auth'
import { amberFrom, firstMissing, openSetup } from '@/lib/setup-ui'

// A slim bar under the top menu on every signed-in page while setup is unfinished. It floats over the page (nothing moves when it
// appears). Tap it to open the next missing step. Any unverified account sees "Verify your email" with a resend button (no wall: it can always be
// closed, Ryan Dec 15). In the last 2 days of the 7-day email window it turns amber and comes back each visit; before that, closing it is remembered.
const DISMISS_KEY = 'br-setup-banner-off'
const AMBER_DISMISS_KEY = 'br-setup-banner-amber-off' // session only: the amber reminder returns on the next visit
const wasDismissed = () => { try { return localStorage.getItem(DISMISS_KEY) === '1' } catch { return false } }
const wasAmberDismissed = () => { try { return sessionStorage.getItem(AMBER_DISMISS_KEY) === '1' } catch { return false } }
const HIDDEN = ['/auth', '/admin', '/eboard', '/arts', '/coming-soon', '/booth']

export default function SetupBanner() {
  const { user, setup } = useAuth()
  const pathname = usePathname()
  const [msg, setMsg] = useState('')
  const [off, setOff] = useState(wasDismissed)
  const [amberOff, setAmberOff] = useState(wasAmberDismissed)
  const [now] = useState(() => Date.now()) // read once: the banner is re-evaluated whenever setup or the page changes
  const missing = firstMissing(setup)
  const amberNow = (() => { const f = amberFrom(setup?.emailDeadlineAt ?? null); return f !== null && now >= f })()
  const shown = !!user && !!setup && !!missing && !HIDDEN.some(p => pathname === p || pathname.startsWith(`${p}/`)) && !(amberNow ? amberOff : off)
  // The bar sits above the top menu: tell the menu and the page how far to move down (CSS var --setup-h).
  useEffect(() => {
    document.documentElement.style.setProperty('--setup-h', shown ? '36px' : '0px')
    return () => { document.documentElement.style.setProperty('--setup-h', '0px') }
  }, [shown])
  if (!user || !setup || !missing || HIDDEN.some(p => pathname === p || pathname.startsWith(`${p}/`))) return null

  const from = amberFrom(setup.emailDeadlineAt)
  const amber = from !== null && now >= from
  const days = setup.emailDeadlineAt ? Math.max(0, Math.ceil((setup.emailDeadlineAt - now) / 86_400_000)) : 0
  if (amber ? amberOff : off) return null
  const unverified = setup.steps.some(x => x.id === 'verifyEmail' && !x.done)
  const tone = amber ? 'bg-[#F2B33D] text-[#1a1710]' : 'bg-br-dk-surface text-br-dk-text border-b border-br-dk-border'

  return (
    <div role="status" className={`fixed top-0 inset-x-0 z-[60] h-9 ${tone}`}>
      <div className="max-w-6xl lg:max-w-[1800px] mx-auto px-4 lg:px-8 xl:px-12 h-9 py-0 flex items-center justify-between gap-3 text-sm">
        <button type="button" onClick={() => openSetup(missing)} className="flex-1 min-w-0 text-left py-1 truncate">
          <span className="font-semibold">{amber ? `Verify your email${days ? ` in ${days} day${days === 1 ? '' : 's'}` : ' now'}` : unverified ? 'Verify your email' : 'Complete Sign Up'}</span>
          {!unverified && <span className={amber ? 'opacity-80' : 'text-br-dk-sub'}> · {setup.doneCount} of {setup.total} done</span>}
        </button>
        {unverified && (
          <button type="button" className="shrink-0 rounded-lg border border-current px-3 py-1 text-sm"
                  onClick={async () => { try { await resendVerification(); setMsg('Sent') } catch (e) { setMsg(e instanceof Error ? e.message : 'Try again in a minute') } }}>
            {msg || 'Resend email'}
          </button>
        )}
        <button type="button" aria-label="Dismiss" className={`shrink-0 px-2 py-1 text-lg leading-none ${amber ? 'opacity-70 hover:opacity-100' : 'text-br-dk-sub hover:text-br-dk-text'}`}
                onClick={() => {
                  if (amber) { try { sessionStorage.setItem(AMBER_DISMISS_KEY, '1') } catch { /* closes for this visit only */ } setAmberOff(true); return }
                  try { localStorage.setItem(DISMISS_KEY, '1') } catch { /* private mode: closes for this visit only */ } setOff(true)
                }}>×</button>
      </div>
    </div>
  )
}
