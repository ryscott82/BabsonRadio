'use client'

import { useState } from 'react'
import { apiGet } from '@/lib/auth'
import { touchesCleanHours } from '@/lib/conduct'
import { PHRASE_MAX, phraseVerdictAt, type DayPart, type PhraseTier } from '@/lib/phraseReference'
import { Field, Key, Pop, T } from './es2/Stage'

// The Explicit phrase reference over the signed-in booth screen, so a word can be checked mid-show without leaving the booth.
// Daytime (6 AM to 8 PM, clean hours) or Nighttime: it starts on the one it is now, and either can be picked to see what is allowed then.
export default function PhraseModal({ onClose }: { onClose: () => void }) {
  const [part, setPart] = useState<DayPart>(() => (touchesCleanHours(Date.now(), Date.now() + 1) ? 'day' : 'night'))
  const [text, setText] = useState('')
  const [result, setResult] = useState<{ q: string; tier: PhraseTier } | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const check = async () => {
    const q = text.trim()
    if (!q) return
    setBusy(true); setError('')
    try { setResult({ q, tier: (await apiGet<{ tier: PhraseTier }>(`/api/words/check?q=${encodeURIComponent(q)}`)).tier }) }
    catch (e) { setResult(null); setError(e instanceof Error ? e.message : 'Could not check right now.') }
    setBusy(false)
  }
  const v = result ? phraseVerdictAt(result.tier, part) : null
  return (
    <Pop id="pop-phrase" title="Explicit phrase reference" onClose={onClose} lg>
      <div className="row" role="group" aria-label="Part of the day">
        <Key size="metal-220x28" on={part === 'day'} aria-pressed={part === 'day'} onClick={() => setPart('day')}>Daytime · 6 AM to 8 PM</Key>
        <Key size="metal-220x28" on={part === 'night'} aria-pressed={part === 'night'} onClick={() => setPart('night')}>Nighttime · 8 PM to 6 AM</Key>
      </div>
      <T>{part === 'day'
        ? 'Daytime is clean hours: no explicit words, no profanity. Slurs are never allowed.'
        : 'Nighttime: explicit words are allowed on an Explicit show. Slurs are never allowed.'}</T>
      <form className="row" onSubmit={e => { e.preventDefault(); void check() }}>
        <div style={{ flex: 1 }}><Field value={text} maxLength={PHRASE_MAX} autoFocus aria-label="Word or phrase" placeholder="Type a word or phrase" onChange={e => { setText(e.target.value); setResult(null) }} /></div>
        <Key disabled={busy || !text.trim()} onClick={() => void check()}>{busy ? 'Checking…' : 'Check'}</Key>
      </form>
      <div className="lcdc text lw grow" role="status" aria-live="polite">
        {v && result ? (
          <>
            <span className={`px blk ${v.tone === 'no' ? 'org' : ''}`}>{v.title}</span>
            <span className="px blk dim">{v.text}</span>
          </>
        ) : <span className={`px blk ${error ? 'org' : 'dim'}`}>{error || 'Not sure? Leave it out.'}</span>}
      </div>
      <T s>The list can miss things. When in doubt, leave it out and ask the E-board. Nothing you type is saved.</T>
    </Pop>
  )
}
