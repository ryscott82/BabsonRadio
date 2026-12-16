'use client'

import { useCallback, useEffect, useState } from 'react'
import { apiGet, apiPatch } from '@/lib/auth'
import { Card, ErrorLine, Page, Skeleton, btn, btnGhost, field } from '@/components/paper/kit'
import QuietWeekGrid from './QuietWeekGrid'
import { gridToQuiet, quietToGrid } from '@/lib/quietGrid'

interface Quiet { value: string; default: string; changed: boolean; changedBy: string | null }

/** The studio quiet hours: days and hours, like "Mon-Fri 10-16:30; Mon-Fri 23-7; Sat-Sun 2-8". Members see a keep-it-low warning; nothing is blocked. */
export default function QuietHoursPanel() {
  const [q, setQ] = useState<Quiet | null>(null)
  const [text, setText] = useState('')
  const [err, setErr] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const grid = quietToGrid(text)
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
      <p className="text-lg max-w-3xl">Studio members booking during these hours see a keep-it-low warning; nothing is blocked. Drag across the week to paint quiet hours on or off.</p>
      {!q && !err && <Skeleton h={160} />}
      {q && (
        <Card>
          <form onSubmit={e => { e.preventDefault(); void save({ value: text }) }} className="space-y-3">
            {grid ? <QuietWeekGrid grid={grid} onChange={g => setText(gridToQuiet(g))} /> : <p className="text-base">The text below cannot be shown on the week. Fix it there, or reset to the recommended hours.</p>}
            <p className="text-base opacity-75">Station time. Shaded cells are quiet.</p>
            <details>
              <summary className="cursor-pointer text-base">Edit as text</summary>
              <input className={`${field} mt-2`} aria-label="Quiet hours as text" value={text} maxLength={300} onChange={e => setText(e.target.value)} />
              <p className="text-sm opacity-75 mt-1">Like Mon-Fri 10-16:30; Mon-Fri 23-7; Sat-Sun 2-8 (hours 0 to 24).</p>
            </details>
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
