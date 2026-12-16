'use client'

import { openSignIn } from '@/lib/signInPrompt'
import { useEffect, type ReactNode } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { useAuth } from '@/contexts/AuthContext'
import { signOut } from '@/lib/auth'

// Guests (any email that is not Babson, Olin or Wellesley) only get the Live page. These stay reachable for everyone.
const ALLOWED = ['/', '/auth', '/about', '/privacy', '/terms', '/support', '/unsubscribe', '/delete-account', '/booth', '/members', '/studio', '/profile']

// Pages a guest is sent to sign in for (they sign out first, so the sign-in page opens instead of bouncing back).
const SIGN_IN_PAGES = ['/library', '/browse', '/shows']
const under = (path: string, p: string) => path === p || path.startsWith(`${p}/`)

/** Sends a guest who opens any other page back to Live, and a locked (unverified) account to the verify screen. The server refuses those calls too. */
export default function GuestFence() {
  const { isGuest, loading } = useAuth()
  const pathname = usePathname()
  const router = useRouter()
  useEffect(() => {
    if (loading) return
    // An unverified account is no longer sent to a verify screen: they get a banner instead (components/setup/SetupBanner.tsx).
    if (!isGuest) return
    if (SIGN_IN_PAGES.some(p => under(pathname, p))) { signOut().finally(() => openSignIn()); return }
    if (!ALLOWED.some(p => pathname === p || (p !== '/' && pathname.startsWith(`${p}/`)))) router.replace('/')
  }, [loading, isGuest, pathname, router])
  return null
}

/** Hides what is inside from guests entirely: no disabled buttons, no teasers. */
export function HideForGuests({ children }: { children: ReactNode }) {
  const { isGuest } = useAuth()
  return isGuest ? null : <>{children}</>
}
