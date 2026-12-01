'use client'

import Link from 'next/link'
import type { LiveAudio } from '@/components/useLiveAudio'

/** The live player's questions: already listening on another device, still listening, and the sign-up nudge for signed-out listeners. */
export default function PlayerDialogs({ a }: { a: Pick<LiveAudio, 'guard' | 'prompt' | 'setPrompt' | 'playHere'> }) {
  const { guard, prompt, setPrompt, playHere } = a
  return (
    <>
      {guard.elsewhere && (
        <div className="fixed inset-0 z-[70] bg-black/60 flex items-end sm:items-center justify-center p-4">
          <div role="alertdialog" aria-modal="true" aria-label="Already listening on another device" className="sk-raised rounded-2xl p-6 w-full max-w-sm space-y-4 text-center">
            <h3 className="font-display text-br-dk-text text-2xl">Already listening</h3>
            <p className="text-sm text-br-dk-sub">{guard.notice || 'You are listening on another device.'}</p>
            <button onClick={playHere} className="sk-btn block w-full rounded-xl py-3 text-sm font-display">Play here</button>
            <button onClick={guard.dismissElsewhere} className="text-sm text-br-dk-sub">Keep listening there</button>
          </div>
        </div>
      )}
      {guard.asking && (
        <div className="fixed inset-0 z-[70] bg-black/60 flex items-end sm:items-center justify-center p-4">
          <div role="alertdialog" aria-modal="true" aria-label="Still listening?" className="sk-raised rounded-2xl p-6 w-full max-w-sm space-y-4 text-center">
            <h3 className="font-display text-br-dk-text text-2xl">Still listening?</h3>
            <p className="text-sm text-br-dk-sub">Tap below to keep listening.</p>
            <button onClick={guard.stillHere} className="sk-btn block w-full rounded-xl py-3 text-sm font-display">Keep listening</button>
          </div>
        </div>
      )}
      {prompt && (
        <div className="fixed inset-0 z-[60] bg-black/60 flex items-end sm:items-center justify-center p-4" onClick={() => setPrompt(false)}>
          <div role="dialog" aria-modal="true" aria-label="Create an account" onClick={e => e.stopPropagation()}
               className="sk-raised rounded-2xl p-6 w-full max-w-sm space-y-4 text-center">
            <h3 className="font-display text-br-dk-text text-2xl">Enjoying Babson Radio?</h3>
            <p className="text-sm text-br-dk-sub">Create a free account for show reminders.</p>
            <Link href="/auth" className="sk-btn block rounded-xl py-3 text-sm font-display">Create account or sign in</Link>
            <button onClick={() => setPrompt(false)} className="text-sm text-br-dk-sub">Keep listening</button>
          </div>
        </div>
      )}
    </>
  )
}
