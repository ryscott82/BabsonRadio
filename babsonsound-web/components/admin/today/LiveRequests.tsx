'use client'

import { useState } from 'react'
import { api } from '@/lib/auth'

export interface LiveRequestRow { id: string; name: string; email: string; at: number }
const ago = (ms: number) => { const m = Math.max(0, Math.round((Date.now() - ms) / 60_000)); return m < 1 ? 'just now' : `${m} min ago` }

/** Someone in the studio with no show booked asked to go live (from the dashboard call; it is fresh every refresh). Shown at the top of the
 *  Overview only while there is a request. Allow lets that sign-in go live for up to 4 hours; the first answer wins. */
export default function LiveRequests({ rows, onChanged }: { rows: LiveRequestRow[]; onChanged: () => void }) {
  const [busy, setBusy] = useState('')
  const [err, setErr] = useState('')
  const [done, setDone] = useState<string[]>([])
  const answer = async (id: string, allow: boolean) => {
    setBusy(id); setErr('')
    try { await api('/api/admin/live-requests', { id, allow }) } catch (e) { setErr(e instanceof Error ? e.message : 'Could not answer.') }
    setBusy(''); setDone(d => [...d, id]); onChanged()
  }
  const shown = rows.filter(r => !done.includes(r.id))
  if (!shown.length && !err) return null
  return (
    <section className="ops-card p-5 space-y-3 shrink-0" aria-label="Requests to go live">
      <h2 className="text-2xl font-light">Request to go live</h2>
      {err && <p role="alert" className="text-base font-semibold bg-white text-[#9d1c14] px-3 py-1">{err}</p>}
      <ul className="divide-y divide-white/25">
        {shown.map(r => (
          <li key={r.id} className="py-3 flex flex-wrap items-center gap-3">
            <span className="flex-1 min-w-[14rem] text-base">
              <b className="font-semibold">{r.name}</b> is in the studio with no show booked and wants to go live. <span className="opacity-80">{r.email} · {ago(r.at)}</span>
            </span>
            <button type="button" className="ops-btn px-4 min-h-11" disabled={!!busy} onClick={() => answer(r.id, true)}>{busy === r.id ? '…' : 'Allow'}</button>
            <button type="button" className="ops-btn px-4 min-h-11" disabled={!!busy} onClick={() => answer(r.id, false)}>Not now</button>
          </li>
        ))}
      </ul>
    </section>
  )
}
