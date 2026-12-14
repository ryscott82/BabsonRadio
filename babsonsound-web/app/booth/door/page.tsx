'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/contexts/AuthContext'
import { api, apiGet } from '@/lib/auth'
import { openSignIn } from '@/lib/signInPrompt'
import { GhostButton, PrimaryButton } from '@/components/AuthUI'

// The page the QR code on the studio door opens (babsonradio.com/booth/door). Signed in already (website, or the app opens this link itself):
// it asks the studio PC to sign you in. Not trained for the radio room yet: straight to the training (/training).
// Signed out: sign in, or create an account (which leads to the training).

type State = 'wait' | 'sending' | 'done' | 'error'

/** Asks the browser where the phone is (it shows its own permission prompt). Resolves quickly with {denied: true} when refused or unavailable; the server decides what that means. */
function whereAmI(): Promise<{ lat?: number; lng?: number; accuracy?: number; denied?: boolean }> {
  return new Promise(resolve => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) return resolve({ denied: true })
    navigator.geolocation.getCurrentPosition(
      p => resolve({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy }),
      () => resolve({ denied: true }),
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 60_000 },
    )
  })
}

function Shell({ children }: { children: React.ReactNode }) {
  return <div className="max-w-md mx-auto my-8 text-center space-y-4">{children}</div>
}

export default function DoorPage() {
  const { user, loading, isGuest } = useAuth()
  const [state, setState] = useState<State>('wait')
  const [name, setName] = useState('')
  const [crew, setCrew] = useState('')
  const [error, setError] = useState('')
  const started = useRef(false)
  const router = useRouter()

  const send = useCallback(async () => {
    setState('sending'); setError('')
    try {
      type R = { ok: boolean; needLocation?: boolean; firstName: string; crew?: boolean; driverName?: string }
      let r = await api<R>('/api/booth/door', {})
      if (r.needLocation) r = await api<R>('/api/booth/door', { geo: await whereAmI() }) // only when the studio checks location
      setName(r.firstName); setCrew(r.crew ? (r.driverName || 'someone') : ''); setState('done')
    } catch (e) { setError(e instanceof Error ? e.message : 'Something went wrong.'); setState('error') }
  }, [])

  useEffect(() => {
    if (loading || !user || isGuest || started.current) return
    started.current = true
    // Training comes first: someone without the radio room badges goes to the training instead of the PC sign-in.
    apiGet<{ trained: boolean }>('/api/studio/self-training')
      .then(r => { if (r.trained) void send(); else router.replace('/training') })
      .catch(() => void send())
  }, [loading, user, isGuest, send, router])

  // The panel: a direct child of <main> with a max-w class turns into the site's brushed metal panel (see .hw-main in hardware.css).
  const title = 'font-display text-4xl tracking-[0.15em]'
  if (loading) return <Shell><p className="text-xl opacity-80">One moment…</p></Shell>
  if (!user) {
    return (
      <Shell>
        <h1 className={title}>Studio sign-in</h1>
        <p className="opacity-80">Sign in and the studio computer will sign you in.</p>
        <PrimaryButton type="button" onClick={() => openSignIn()}>Sign in</PrimaryButton>
        <p className="opacity-80 pt-2">New here? Make an account, then do the quick training.</p>
        <GhostButton type="button" className="underline" onClick={() => openSignIn(true)}>Create account</GhostButton>
      </Shell>
    )
  }
  if (isGuest) {
    return <Shell><h1 className={title}>Students only</h1><p className="opacity-80">The studio is for Babson, Olin and Wellesley students.</p></Shell>
  }
  return (
    <Shell>
      {state === 'done' ? (
        <>
          <h1 className={`${title} break-words`}>Hi {name.includes('@') ? name.split('@')[0] : name}</h1>
          {crew ? (
            <>
              <p className="text-xl">You’re in the studio with {crew}.</p>
              <p className="opacity-70">You’re added to the show. To run the studio yourself, use Take control on the studio screen when {crew} is done.</p>
            </>
          ) : <p className="text-xl">Look at the studio screen. You’ll be signed in in a few seconds.</p>}
          <GhostButton type="button" className="underline" onClick={() => { started.current = true; void send() }}>Scan didn’t work? Try again</GhostButton>
        </>
      ) : state === 'error' ? (
        <>
          <h1 className={title}>Couldn’t sign you in</h1>
          <p className="text-lg">{error}</p>
          <PrimaryButton type="button" onClick={() => void send()}>Try again</PrimaryButton>
        </>
      ) : <p className="text-xl opacity-80">Signing you in at the studio…</p>}
    </Shell>
  )
}
