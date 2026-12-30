'use client'

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { type User } from 'firebase/auth'
import { api, apiGet, onAuthChange, getUserDoc, refreshUser } from '@/lib/auth'
import type { SetupState } from '@/lib/setup'
import { devDemoSession } from '@/lib/devDemo'

export type Level = 'guest' | 'student' | 'arts' | 'director' | 'admin'

/** What /api/me says about access. The server is the source of truth, so the browser does not guess from the email. */
interface Me { level: Level; studioTrained: boolean; radioTrained: boolean; isBabson: boolean; setup?: SetupState }
const loadMe = () => apiGet<Me>('/api/me').catch(() => null)

interface UserDoc {
  id: string
  firstName?: string
  lastName?: string
  username?: string
  displayName: string
  email: string
  hasPhone?: boolean
  /** One access level per person. Only the server writes it. */
  level?: Level
  studioTrained?: boolean
  radioTrained?: boolean
  accountType?: 'babson' | 'guest'
  [key: string]: unknown
}

interface AuthContextValue {
  user: User | null
  userDoc: UserDoc | null
  loading: boolean
  isAdmin: boolean
  isDirector: boolean
  /** BabsonARTS staff (the Settings menu). */
  isArts: boolean
  /** guest | student | director | admin (guest until the profile loads) */
  level: Level
  /** badges; directors and admins count as both */
  studioTrained: boolean
  radioTrained: boolean
  /** student or above with a verified school email (the old name is kept so existing screens keep working) */
  isBabson: boolean
  /** signed in without a school email (a guest: live radio only) */
  isGuest: boolean
  /** signed in, email not verified, and the 7-day grace period is over */
  needsVerification: boolean
  /** LIVE radio: everyone who is signed in */
  canListenLive: boolean
  /** Student features (reactions, ratings, slots, friends): students and above */
  hasMemberAccess: boolean
  /** The Library: students and above */
  hasLibraryAccess: boolean
  /** Progressive setup (steps, how many are done, the one step to ask about now), from the same /api/me call. Null until it loads. */
  setup: SetupState | null
  /** Use the setup state a save or skip just returned, so nothing has to be fetched again. */
  applySetup: (s: SetupState) => void
  reload: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue>({
  user: null, userDoc: null, loading: true, isAdmin: false, isDirector: false, isArts: false,
  level: 'guest', studioTrained: false, radioTrained: false,
  isBabson: false, isGuest: false, needsVerification: false,
  canListenLive: false, hasMemberAccess: false, hasLibraryAccess: false,
  setup: null, applySetup: () => {},
  reload: async () => {},
})

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser]         = useState<User | null>(null)
  const [userDoc, setUserDoc]   = useState<UserDoc | null>(null)
  const [me, setMe]             = useState<Me | null>(null)
  const [loading, setLoading]   = useState(true)
  const [graceUntil, setGrace]  = useState(0)
  const [now, setNow]           = useState(() => Date.now())

  useEffect(() => {
    // Developer-only demo sign-in: null everywhere except `next dev` on localhost, and removed from the production build (see lib/devDemo.ts).
    const demo = devDemoSession()
    if (demo) {
      queueMicrotask(() => {
        setUser(demo.user); setUserDoc(demo.userDoc as unknown as UserDoc); setMe(demo.me as Me); setLoading(false)
      })
      return
    }
    const unsub = onAuthChange(async (firebaseUser) => {
      // Signing in (or creating an account) counts as loading until the profile is in. Otherwise there is a moment with a user but no
      // profile, which reads as a guest, and GuestFence sends them off the page they were on (for example the training).
      if (firebaseUser) setLoading(true)
      setUser(firebaseUser)
      if (firebaseUser) {
        const tokenResult = await firebaseUser.getIdTokenResult().catch(() => null)
        setGrace(typeof tokenResult?.claims.graceUntil === 'number' ? tokenResult.claims.graceUntil : 0)
        setUserDoc((await getUserDoc(firebaseUser.uid).catch(() => null)) as UserDoc | null)
        setMe(await loadMe())
        // Arrived on someone's invite link (/r/<code>)? Credit it once; the server only counts brand-new accounts.
        if (typeof document !== 'undefined' && document.cookie.includes('br_ref=')) void api('/api/referrals/claim', {}).catch(() => {})
      } else {
        setUserDoc(null)
        setMe(null)
        setGrace(0)
      }
      setLoading(false)
    })
    return unsub
  }, [])

  // Re-evaluate when the 7-day verify window ends.
  useEffect(() => {
    if (graceUntil <= Date.now()) return
    const t = setTimeout(() => setNow(Date.now()), Math.min(graceUntil - Date.now() + 500, 2 ** 31 - 1))
    return () => clearTimeout(t)
  }, [graceUntil])

  const reload = useCallback(async () => {
    const u = await refreshUser()
    setUser(u)
    const claims = (await u?.getIdTokenResult(true))?.claims
    setGrace(typeof claims?.graceUntil === 'number' ? claims.graceUntil : 0)
    setNow(Date.now())
    if (u) {
      setUserDoc((await getUserDoc(u.uid).catch(() => null)) as UserDoc | null)
      setMe(await loadMe())
    }
  }, [])

  const applySetup = useCallback((setup: SetupState) => setMe(m => (m ? { ...m, setup } : m)), [])

  const level: Level = me?.level ?? 'guest'
  const demo = userDoc?.demo === true // the hidden App Store reviewer account
  const inGrace = graceUntil > now
  const unverified = !!user && !user.emailVerified && !demo
  const isBabson = !!me?.isBabson && (user?.emailVerified === true || inGrace || demo)
  const needsVerification = unverified && !inGrace
  const isGuest = !!user && !me?.isBabson
  const isStudent = isBabson
  const isAdmin = isBabson && level === 'admin'
  const isDirector = isBabson && (level === 'admin' || level === 'director')
  const isArts = isBabson && level === 'arts'
  const studioTrained = isDirector || isArts || (isBabson && me?.studioTrained === true)
  const radioTrained = isDirector || isArts || (isBabson && me?.radioTrained === true)

  return (
    <AuthContext.Provider value={{
      user, userDoc, loading, isAdmin, isDirector, isArts, level, studioTrained, radioTrained, isBabson, isGuest, needsVerification,
      canListenLive: !!user, // anyone signed in can listen; unverified accounts are never locked out
      hasMemberAccess: isStudent,
      hasLibraryAccess: isStudent,
      setup: me?.setup ?? null, applySetup,
      reload,
    }}>
      {children}
    </AuthContext.Provider>
  )
}

export const useAuth = () => useContext(AuthContext)
