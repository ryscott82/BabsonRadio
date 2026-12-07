'use client'

import { useCallback, useEffect, useState } from 'react'
import { apiGet, apiPatch } from '@/lib/auth'

interface Quiet { value: string; default: string; changed: boolean; changedBy: string | null }

/** The studio quiet hours: days and hours, like "Mon-Fri 10-16:30; Mon-Fri 23-7; Sat-Sun 2-8". Members see a keep-it-low warning; nothing is blocked. */
export default function QuietHoursPanel() {
  const [q, setQ] = useState<Quiet | null>(null)
  const [text, setText] = useState('')
  const [err, setErr] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const load = useCallback(() => { apiGet<Quiet>('/api/portal/quiet-hours').then(r => { setQ(r); setText(r.value) }).catch(e => setErr(e instanceof Error ? e.message : 'Could not load.')) }, [])
  useEffect(() => { queueMicrotask(load) }, [load])

  async function save(body: Record<string, unknown>) {
    setErr(''); setMsg(''); setBusy(true)
    try {
      await apiPatch('/api/portal/quiet-hours', body)
      setMsg('Saved.'); load()
    } catch (e) { setErr(e instanceof Error ? e.message : 'Could not save.') }
    setBusy(false)
  }

  return (
    <div className="px-5 lg:px-8 py-6 space-y-5 max-w-3xl">
      <h1 className="text-4xl font-light leading-tight">Quiet hours</h1>
      <p className="text-base">When the studio is in quiet hours, members who book or request a show see a warning to keep it low. Nothing is blocked. Write days and hours, separated by semicolons.</p>
      {!q && !err && <div className="ops-card min-h-[8rem] p-4" aria-busy="true" />}
      {q && (
        <form onSubmit={e => { e.preventDefault(); void save({ value: text }) }} className="ops-card p-5 space-y-3">
          <label className="block text-base">Quiet hours
            <input className="ops-field w-full min-h-11 mt-1" value={text} maxLength={300} onChange={e => setText(e.target.value)} />
          </label>
          <p className="text-base opacity-90">Example: Mon-Fri 10-16:30; Mon-Fri 23-7; Sat-Sun 2-8. Hours are 0 to 24 in station time.</p>
          {q.changed && <p className="text-base opacity-90">Recommended: {q.default}</p>}
          {err && <p role="alert" className="text-base font-semibold">{err}</p>}
          {msg && <p role="status" className="text-base">{msg}</p>}
          <div className="flex flex-wrap gap-3">
            <button type="submit" disabled={busy || text === q.value} className="ops-btn px-5 min-h-11 disabled:opacity-50">Save</button>
            {q.changed && <button type="button" disabled={busy} onClick={() => void save({ reset: true })} className="ops-btn px-5 min-h-11">Use the recommended hours</button>}
          </div>
        </form>
      )}
    </div>
  )
}
