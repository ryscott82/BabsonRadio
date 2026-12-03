'use client'

import { useState } from 'react'
import { api } from '@/lib/auth'
import { errText } from './helper'
import Modal from './Modal'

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
    <Modal onClose={onClose}>
      <div className="space-y-5">
        <h2 className="hw-title text-4xl">Report damage</h2>
        {sent ? (
          <>
            <p className="lbl text-2xl">Sent. Thank you, the E-board has it.</p>
            <button type="button" onClick={onClose} className="gbtn gbtn-go h-16 w-full text-2xl">Done</button>
          </>
        ) : (
          <>
            <p className="lbl text-xl">Anything broken or not working right. The E-board gets it straight away.</p>
            <div className="grid grid-cols-3 gap-2">
              {ITEMS.map(i => (
                <button key={i} type="button" onClick={() => setItem(i)} aria-pressed={item === i} className={`gbtn h-14 text-lg ${item === i ? 'gbtn-go' : ''}`}>{i}</button>
              ))}
            </div>
            <textarea value={what} onChange={e => setWhat(e.target.value)} maxLength={1500} rows={3} autoFocus aria-label="What happened"
                      placeholder="Mic 2 headphones cut out." className="gfield w-full p-4 text-xl resize-none" />
            {error && <p className="text-lg warn" role="alert">{error}</p>}
            <div className="grid grid-cols-2 gap-3">
              <button type="button" onClick={onClose} className="gbtn h-16 text-2xl">Cancel</button>
              <button type="button" onClick={send} disabled={busy} className="gbtn gbtn-go h-16 text-2xl">{busy ? 'Sending…' : 'Send report'}</button>
            </div>
          </>
        )}
      </div>
    </Modal>
  )
}
