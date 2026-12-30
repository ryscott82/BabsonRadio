'use client'

import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { apiGet } from '@/lib/auth'
import type { Suggestion } from '@/lib/guestPicker'

const field: CSSProperties = { width: '100%', boxSizing: 'border-box', borderRadius: 6, border: '1px solid rgba(0,0,0,.35)', padding: '6px 8px', font: '600 14px inherit', background: '#f4f5f6', color: '#1b1d20' }
const small: CSSProperties = { height: 30, fontSize: 14 }

/** Hosts of a recorded show, with a type-ahead to add someone after it aired (same people search as the guest list). */
export default function HostAdder({ hosts, busy, onAdd, onRemove }: {
  hosts: { id: string; name: string; me: boolean }[]; busy: boolean; onAdd: (id: string) => void; onRemove: (id: string) => void
}) {
  const [q, setQ] = useState('')
  const [sugg, setSugg] = useState<Suggestion[]>([])
  const seq = useRef(0)
  useEffect(() => {
    const text = q.trim()
    if (text.length < 2) { queueMicrotask(() => setSugg([])); return }
    const n = ++seq.current
    const t = setTimeout(() => {
      apiGet<{ results: Suggestion[] }>(`/api/people/suggest?q=${encodeURIComponent(text)}`)
        .then(r => { if (n === seq.current) setSugg(r.results) }).catch(() => { if (n === seq.current) setSugg([]) })
    }, 250)
    return () => clearTimeout(t)
  }, [q])

  return (
    <div style={{ marginTop: 8, display: 'grid', gap: 6 }}>
      <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'grid', gap: 4 }}>
        {hosts.map(h => (
          <li key={h.id} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14, fontWeight: 600 }}>
            <span style={{ flex: 1 }}>{h.me ? `${h.name} (you)` : h.name}</span>
            {hosts.length > 1 && <button type="button" className="ekey" style={small} disabled={busy} onClick={() => onRemove(h.id)}>Remove</button>}
          </li>
        ))}
      </ul>
      <label style={{ fontSize: 13, fontWeight: 700 }}>Add a host<input style={field} value={q} placeholder="Type a name" onChange={e => setQ(e.target.value)} /></label>
      {sugg.length > 0 && (
        <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'grid', gap: 4 }}>
          {sugg.map(s => (
            <li key={s.id}>
              <button type="button" className="ekey" style={{ ...small, width: '100%', justifyContent: 'flex-start', padding: '0 10px' }} disabled={busy}
                      onClick={() => { onAdd(s.id); setQ(''); setSugg([]) }}>
                {s.name} <span style={{ opacity: 0.7, fontWeight: 500 }}>{s.emailMasked}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <p style={{ margin: 0, fontSize: 12, fontWeight: 600 }}>Hosts see the show in their recorded shows and can edit it.</p>
    </div>
  )
}
