'use client'

import { useState } from 'react'
import { api } from '@/lib/auth'
import { errText } from './helper'
import { Area, Key, Pop, T } from './es2/Stage'

/** Leave a note for whoever uses the studio next (shown to them for 24 hours). */
export default function NoteBox({ sessionId, onClose }: { sessionId: string; onClose: () => void }) {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const save = async () => {
    setBusy(true); setError('')
    try { await api('/api/booth/note', { sessionId, text }); onClose() } catch (e) { setError(errText(e)) } finally { setBusy(false) }
  }
  return (
    <Pop id="pop-note" title="Note for the next host" onClose={onClose} plain>
      <T>Shows on this screen for whoever signs in next, for 24 hours.</T>
      <Area rows={6} value={text} onChange={e => setText(e.target.value)} maxLength={300} autoFocus aria-label="Note" placeholder="The left mic crackles. The aux cable is in the drawer." />
      {error && <T warn role="alert">{error}</T>}
      <div className="keys">
        <Key onClick={onClose}>Cancel</Key>
        <Key size="green-150x28" onClick={save} disabled={busy || !text.trim()}>{busy ? 'Saving…' : 'Leave note'}</Key>
      </div>
    </Pop>
  )
}
