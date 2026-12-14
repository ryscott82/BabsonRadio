'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useState } from 'react'
import { useAuth } from '@/contexts/AuthContext'
import { api } from '@/lib/auth'
import { TERMS_VERSION } from '@/lib/terms'

/**
 * When the Terms or Privacy Policy change (TERMS_VERSION in lib/terms.ts), everyone signed in gets one quick box the next time they open
 * the site: tick "I agree" and continue. It never shows on the Terms and Privacy pages themselves (so they can read them first), on the
 * booth, or for the hidden App Store reviewer account. New accounts agree at sign-up, so they never see it.
 */
export default function TermsGate() {
  const { user, userDoc, loading, reload } = useAuth()
  const path = usePathname() ?? ''
  const [ok, setOk] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [done, setDone] = useState(false)
  if (loading || !user || !userDoc || done) return null
  if (userDoc.demo === true || userDoc.termsVersion === TERMS_VERSION) return null
  if (path === '/terms' || path === '/privacy' || path.startsWith('/booth')) return null

  async function agree() {
    setBusy(true); setErr('')
    try { await api('/api/me', { acceptTerms: TERMS_VERSION }); setDone(true); void reload() }
    catch (e) { setErr(e instanceof Error ? e.message : 'Could not save. Try again.') }
    setBusy(false)
  }
  return (
    <div className="terms-gate" role="dialog" aria-modal="true" aria-labelledby="terms-gate-h">
      <div className="terms-gate-card">
        <h2 id="terms-gate-h">We updated our Terms</h2>
        <p>Please read what changed in the <Link href="/terms">Terms of Use</Link> and the <Link href="/privacy">Privacy Policy</Link>, then agree to keep using Babson Radio.</p>
        <label className="terms-gate-check">
          <input type="checkbox" checked={ok} onChange={e => setOk(e.target.checked)} />
          <span>I agree to the Terms of Use and the Privacy Policy</span>
        </label>
        {err && <p role="alert" className="terms-gate-err">{err}</p>}
        <button type="button" disabled={!ok || busy} onClick={agree}>{busy ? 'Saving…' : 'Continue'}</button>
      </div>
    </div>
  )
}
