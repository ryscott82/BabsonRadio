'use client'

import { useEffect, useState } from 'react'
import { api, apiGet } from '@/lib/auth'

interface Song { a: string; t: string; al?: string }

/**
 * "Add your songs" (Studio page, on the booking form and after booking): tell us what you want on the booth PC, and search what is
 * already there. Songs already on the PC are not saved again. Uses the booth computer's look (k-well).
 */
export default function AddSongs({ bookingId = '', big = false }: { bookingId?: string; big?: boolean }) {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [res, setRes] = useState<{ added: string[]; already: string[] } | null>(null)
  const [q, setQ] = useState('')
  const [found, setFound] = useState<Song[] | null>(null)
  const [total, setTotal] = useState<number | null>(null)

  useEffect(() => {
    const term = q.trim()
    if (term.length < 2) { queueMicrotask(() => setFound(null)); return }
    let stop = false
    const id = window.setTimeout(() => {
      apiGet<{ total: number; results: Song[] }>('/api/studio/songs?q=' + encodeURIComponent(term)).then(r => { if (!stop) { setFound(r.results); setTotal(r.total) } }).catch(() => { if (!stop) setFound([]) })
    }, 250)
    return () => { stop = true; window.clearTimeout(id) }
  }, [q])

  async function send() {
    if (!text.trim()) return
    setBusy(true); setErr(''); setRes(null)
    try { const r = await api<{ added: string[]; already: string[] }>('/api/studio/songs', { text, bookingId }); setRes(r); setText('') }
    catch (e) { setErr(e instanceof Error ? e.message : 'Could not send your songs.') }
    setBusy(false)
  }
  const field = { display: 'block', width: '100%', borderRadius: 6, border: 0, padding: '6px 10px', font: '600 15px inherit', marginTop: 4 } as const
  return (
    <div className="k-well" style={big ? { textAlign: 'left', maxWidth: 560, margin: '16px auto 0' } : undefined}>
      <h4>Add your songs</h4>
      <p style={{ margin: '0 0 8px', fontSize: big ? 16 : 14, fontWeight: 600, lineHeight: 1.35 }}>Playing songs from the booth PC? Tell us which ones so they are ready to go. Every song you add grows the station&apos;s library.</p>
      <label className="k-lbl" style={{ fontSize: 14, fontWeight: 700 }}>Songs you want, one per line
        <textarea value={text} onChange={e => setText(e.target.value)} rows={big ? 4 : 3} maxLength={4000} placeholder={'Beyoncé - Halo\nOctane by Don Toliver'} style={{ ...field, resize: 'vertical' }} />
      </label>
      {err && <p className="k-err" role="alert" style={{ marginTop: 6 }}>{err}</p>}
      {res && (
        <p style={{ margin: '6px 0 0', fontSize: 14, fontWeight: 600 }} role="status">
          {res.added.length > 0 && <>Thanks, {res.added.length === 1 ? 'that song is' : `those ${res.added.length} songs are`} on the list for the booth PC.</>}
          {res.already.length > 0 && <> Already on the booth PC, no need to add: {res.already.join('; ')}.</>}
        </p>
      )}
      <div style={{ marginTop: 8 }}><button type="button" className="ekey go" disabled={busy || !text.trim()} onClick={send}>{busy ? 'Sending…' : 'Send to the booth PC'}</button></div>
      <label className="k-lbl" style={{ display: 'block', marginTop: 14, fontSize: 14, fontWeight: 700 }}>What is already on the booth PC?
        <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search by song, artist or album" autoComplete="off" spellCheck={false} style={{ ...field, height: 34, padding: '0 10px' }} />
      </label>
      {found && (
        found.length === 0
          ? <p style={{ margin: '6px 0 0', fontSize: 14, fontWeight: 600 }}>Not on the booth PC. Add it above.</p>
          : <ul style={{ listStyle: 'none', margin: '6px 0 0', padding: 0, maxHeight: 190, overflowY: 'auto', fontSize: 14, fontWeight: 600 }} aria-label="On the booth PC">
              {found.map((s, i) => <li key={i} style={{ padding: '2px 0' }}>{s.t}{s.a ? <span style={{ fontWeight: 500 }}> · {s.a}</span> : null}</li>)}
              {total !== null && <li style={{ opacity: .7, paddingTop: 4, fontWeight: 500 }}>{total.toLocaleString('en-US')} songs on the booth PC</li>}
            </ul>
      )}
    </div>
  )
}
