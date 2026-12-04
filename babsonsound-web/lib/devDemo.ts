// Developer-only demo sign-in, so the signed-in screens (the booth, the admin pages) can be looked at without a real account.
//
// It exists ONLY when the site runs as `next dev` AND the page is on localhost. `process.env.NODE_ENV` is replaced with a constant when
// the site is built, so the bundler removes everything below from the production build: nothing here ships to babsonradio.com.
// It signs nobody in on the server: the fake user has no real token, so every /api route still says "sign in" (a test or a stand-in
// server has to answer the calls). Turn it on with ?demo=admin (or director, student) on a localhost address.
import type { User } from 'firebase/auth'

export type DemoLevel = 'admin' | 'director' | 'student'

export interface DemoSession {
  user: User
  userDoc: Record<string, unknown>
  me: { level: DemoLevel; studioTrained: boolean; radioTrained: boolean; isBabson: true }
}

const KEY = 'br-dev-demo'
const LEVELS: DemoLevel[] = ['admin', 'director', 'student']

/** Pure decision, so it can be tested: which demo level (if any) a dev page on this host and address asks for. */
export function demoLevelFor(nodeEnv: string | undefined, hostname: string, search: string, stored: string | null): DemoLevel | null {
  if (nodeEnv !== 'development') return null
  if (hostname !== 'localhost' && hostname !== '127.0.0.1') return null
  const asked = new URLSearchParams(search).get('demo')
  if (asked === 'off') return null
  const pick = asked ?? stored
  return LEVELS.find(l => l === pick) ?? null
}

export function devDemoSession(): DemoSession | null {
  if (process.env.NODE_ENV !== 'development' || typeof window === 'undefined') return null
  let stored: string | null = null
  try { stored = window.sessionStorage.getItem(KEY) } catch { /* private window: the address alone decides */ }
  const level = demoLevelFor(process.env.NODE_ENV, window.location.hostname, window.location.search, stored)
  try {
    if (level) window.sessionStorage.setItem(KEY, level)
    else window.sessionStorage.removeItem(KEY)
  } catch { /* nothing to remember it with */ }
  if (!level) return null
  const user = {
    uid: 'demo-dev', email: 'demo@localhost', displayName: 'Demo Host', emailVerified: true, providerData: [],
    getIdToken: async () => 'demo-dev-not-a-token',
    getIdTokenResult: async () => ({ claims: {} }),
  } as unknown as User
  return {
    user,
    userDoc: { id: 'demo-dev', firstName: 'Demo', lastName: 'Host', displayName: 'Demo Host', email: 'demo@localhost', level },
    me: { level, studioTrained: true, radioTrained: true, isBabson: true },
  }
}
