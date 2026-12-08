'use client'

import { useCallback, useEffect, useState } from 'react'
import { apiGet, apiPatch } from '@/lib/auth'
import { Card, ErrorLine, Page, Skeleton, btn, btnGhost, field } from '@/components/paper/kit'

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
    <Page title="Quiet hours" sub="When members get the keep-it-low warning">
      <p className="text-lg max-w-3xl">Members who book the studio or request a show during quiet hours see a warning. Nothing is blocked. Write days and hours, separated by semicolons.</p>
      {!q && !err && <Skeleton h={160} />}
      {q && (
        <Card>
          <form onSubmit={e => { e.preventDefault(); void save({ value: text }) }} className="space-y-3">
            <label className="block text-lg">Quiet hours
              <input className={`${field} mt-1`} value={text} maxLength={300} onChange={e => setText(e.target.value)} />
            </label>
            <p className="text-base opacity-75">For example: Mon-Fri 10-16:30; Mon-Fri 23-7; Sat-Sun 2-8. Hours run 0 to 24, station time.</p>
            {q.changed && <p className="text-base opacity-75">Recommended: {q.default}</p>}
            {err && <ErrorLine>{err}</ErrorLine>}
            {msg && <p role="status" className="text-lg text-[#0f5233]">{msg}</p>}
            <div className="flex flex-wrap gap-3">
              <button type="submit" disabled={busy || text === q.value} className={btn}>Save</button>
              {q.changed && <button type="button" disabled={busy} onClick={() => void save({ reset: true })} className={btnGhost}>Use the recommended hours</button>}
            </div>
          </form>
        </Card>
      )}
      {!q && err && <ErrorLine>{err}</ErrorLine>}
    </Page>
  )
}
