'use client'

import { useState } from 'react'
import { api } from '@/lib/auth'
import { errText } from './helper'
import { Area, Key, Pop, T } from './es2/Stage'

// The same list as the damage report on the Members page.
const ITEMS = ['Microphone', 'Headphones', 'Mixer or controller', 'Turntable', 'Speakers', 'Computer or screen', 'Cables', 'Furniture or room', 'Something else']

/** Report damage from the booth: goes to the E-board as a report (Admin > Feedback, and a push to staff), like the Members page. */
export default function DamageBox({ onClose }: { onClose: () => void }) {
  const [item, setItem] = useState(ITEMS[0])
  const [what, setWhat] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [sent, setSent] = useState(false)
  const send = async () => {
    if (what.trim().length < 5) { setError('Say what happened in a few words.'); return }
    setBusy(true); setError('')
    try {
      await api('/api/feedback', { type: 'report', message: what.trim(), page: '/booth', platform: 'web', target: { kind: 'other', label: `Studio damage: ${item}` } })
      setSent(true)
    } catch (e) { setError(errText(e)) } finally { setBusy(false) }
  }
  return (
    <Pop id="pop-damage" title="Report damage" onClose={onClose} lg>
      {sent ? (
        <>
          <T b>Sent. Thank you, the E-board has it.</T>
          <div className="keys"><Key size="green-150x28" onClick={onClose}>Done</Key></div>
        </>
      ) : (
        <>
          <T>Anything broken or not working right. The E-board gets it straight away.</T>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 220px)', gap: '8px 10px', flex: 'none' }} role="group" aria-label="What is broken">
            {ITEMS.map(i => <Key key={i} size="metal-220x28" on={item === i} aria-pressed={item === i} onClick={() => setItem(i)}>{i}</Key>)}
          </div>
          <Area rows={5} value={what} onChange={e => setWhat(e.target.value)} maxLength={1500} autoFocus aria-label="What happened" placeholder="What happened? Mic 2 headphones cut out." />
          {error && <T warn role="alert">{error}</T>}
          <div className="keys">
            <Key onClick={onClose}>Cancel</Key>
            <Key size="green-150x28" onClick={send} disabled={busy}>{busy ? 'Sending…' : 'Send report'}</Key>
          </div>
        </>
      )}
    </Pop>
  )
}
