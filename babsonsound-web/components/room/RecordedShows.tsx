'use client'

import { useCallback, useEffect, useState, type CSSProperties } from 'react'
import Link from 'next/link'
import { api, apiGet } from '@/lib/auth'
import PublicAgreement, { type PublicSignature } from '@/components/PublicAgreement'
import type { AdultStatus } from '@/lib/publicContent'
import { SHOW_CATEGORIES } from '@/lib/recordingsCore'
import { mmss } from '@/lib/membersPage'
import { click } from './sound'
import HostAdder from './HostAdder'
import FlipCounter from './FlipCounter'
import { episodePath } from '@/lib/episodeLink'

interface Ep { id: string; title: string; description: string; category: string; duration: number; publishedAt: number; visibility: 'public' | 'private'; contributors: string[]; deleteRequested: boolean; hosts?: { id: string; name: string; me: boolean }[] }
interface Mine { status: AdultStatus; items: Ep[] }

const field: CSSProperties = { width: '100%', boxSizing: 'border-box', borderRadius: 6, border: '1px solid rgba(0,0,0,.35)', padding: '6px 8px', font: '600 14px inherit', background: '#f4f5f6', color: '#1b1d20' }
const small: CSSProperties = { height: 30, fontSize: 14 }

/** Recorded shows you were part of (you hosted, signed in at the studio, or were added): listen, edit, switch public or students only, ask to delete.
 *  Nothing is deleted from here: staff approve a deletion request. */
export default function RecordedShows() {
  const [data, setData] = useState<Mine | null>(null)
  const [err, setErr] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const [mode, setMode] = useState<{ id: string; kind: 'edit' | 'public' | 'delete' | 'hosts' } | null>(null)
  const [form, setForm] = useState({ title: '', description: '', category: '' })
  const [sig, setSig] = useState<PublicSignature | null>(null)
  const [reason, setReason] = useState('')

  const load = useCallback(() => apiGet<Mine>('/api/episodes/mine').then(setData).catch(e => setErr(e instanceof Error ? e.message : 'Could not load your recordings.')), [])
  useEffect(() => { queueMicrotask(() => { void load() }) }, [load])

  async function run(path: string, body: Record<string, unknown>, done: string) {
    setBusy(true); setErr(''); setMsg('')
    try { await api(path, body); click('clunk'); setMode(null); setSig(null); setReason(''); setMsg(done); await load() }
    catch (e) { setErr(e instanceof Error ? e.message : 'Could not save.') }
    setBusy(false)
  }
  const open = (ep: Ep, kind: 'edit' | 'public' | 'delete' | 'hosts') => {
    click('tick'); setErr(''); setMsg(''); setSig(null); setReason('')
    if (mode?.id === ep.id && mode.kind === kind) { setMode(null); return }
    setForm({ title: ep.title, description: ep.description, category: ep.category }); setMode({ id: ep.id, kind })
  }

  return (
    <div className="k-body" style={{ gridTemplateColumns: '1fr', overflowY: 'auto' }}>
      <div className="k-well" style={{ alignSelf: 'start' }}>
        <h4>My recorded shows</h4>
        <FlipCounter />
        <p style={{ margin: '0 0 8px', fontSize: 13, fontWeight: 600 }}>Shows recorded in the studio while you were signed in or added. They are for Babson students unless you make one public. Deleting needs the E-board to approve.</p>
        {err && <p className="k-err" role="alert">{err}</p>}
        {msg && <p className="k-ok2" role="status">{msg}</p>}
        {!data && !err && <p style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>Loading…</p>}
        {data && data.items.length === 0 && <p style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>Nothing yet. Recordings from the studio computer show up here a few minutes after you save them.</p>}
        {data?.items.map(ep => {
          const m = mode?.id === ep.id ? mode.kind : null
          return (
            <div key={ep.id} style={{ padding: '8px 0', borderTop: '1px solid rgba(0,0,0,.12)' }}>
              <div style={{ fontSize: 15, fontWeight: 700, lineHeight: 1.3 }}>{ep.title}</div>
              <div style={{ fontSize: 13, fontWeight: 500 }}>
                {ep.publishedAt ? new Date(ep.publishedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : ''}
                {ep.duration ? ` · ${mmss(ep.duration)}` : ''} · <b>{ep.visibility === 'public' ? 'Public' : 'Students only'}</b>{ep.deleteRequested ? ' · Deletion requested' : ''}
              </div>
              {ep.hosts && ep.hosts.length > 0 && <div style={{ fontSize: 13, fontWeight: 600 }}>Hosts: {ep.hosts.map(h => h.me ? 'You' : h.name).join(', ')}</div>}
              <div style={{ display: 'flex', gap: 8, marginTop: 6, flexWrap: 'wrap' }}>
                <Link href={episodePath(ep)} className="ekey go" style={{ ...small, display: 'inline-grid', placeItems: 'center', padding: '0 12px', textDecoration: 'none' }}>Listen</Link>
                <button type="button" className="ekey" style={small} onClick={() => open(ep, 'edit')}>Edit</button>
                <button type="button" className="ekey" style={small} onClick={() => open(ep, 'hosts')}>Hosts…</button>
                {ep.visibility === 'public'
                  ? <button type="button" className="ekey" style={small} disabled={busy} onClick={() => run('/api/episodes/visibility', { episodeId: ep.id, public: false }, 'Now for Babson students only.')}>Make private</button>
                  : <button type="button" className="ekey" style={small} onClick={() => open(ep, 'public')}>Make public…</button>}
                {ep.deleteRequested
                  ? <button type="button" className="ekey" style={small} disabled={busy} onClick={() => run('/api/episodes/delete-request', { episodeId: ep.id, cancel: true }, 'Deletion request taken back.')}>Cancel deletion request</button>
                  : <button type="button" className="ekey" style={small} onClick={() => open(ep, 'delete')}>Request deletion…</button>}
              </div>
              {m === 'edit' && (
                <form style={{ marginTop: 8, display: 'grid', gap: 6 }} onSubmit={e => { e.preventDefault(); void run('/api/episodes/update', { episodeId: ep.id, ...form }, 'Saved.') }}>
                  <label style={{ fontSize: 13, fontWeight: 700 }}>Title<input style={field} value={form.title} maxLength={80} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} /></label>
                  <label style={{ fontSize: 13, fontWeight: 700 }}>Description<textarea style={field} rows={3} value={form.description} maxLength={500} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} /></label>
                  <label style={{ fontSize: 13, fontWeight: 700 }}>Type<select style={field} value={form.category} onChange={e => setForm(f => ({ ...f, category: e.target.value }))}><option value="">Not set</option>{SHOW_CATEGORIES.map(c => <option key={c}>{c}</option>)}</select></label>
                  <div style={{ display: 'flex', gap: 8 }}><button type="submit" className="ekey go" style={small} disabled={busy || !form.title.trim()}>Save</button><button type="button" className="ekey" style={small} onClick={() => setMode(null)}>Cancel</button></div>
                </form>
              )}
              {m === 'hosts' && (
                <HostAdder hosts={ep.hosts ?? []} busy={busy}
                           onAdd={add => run('/api/episodes/hosts', { episodeId: ep.id, add }, 'Added as a host.')}
                           onRemove={remove => run('/api/episodes/hosts', { episodeId: ep.id, remove }, 'Removed.')} />
              )}
              {m === 'public' && (
                <div style={{ marginTop: 8, display: 'grid', gap: 8 }}>
                  {/* the agreement is written for the dark site, so it sits on a dark panel */}
                  <div style={{ background: 'var(--br-surface)', color: 'var(--br-text)', borderRadius: 10, padding: 8 }}><PublicAgreement status={data.status} onChange={setSig} /></div>
                  {data.status === 'adult' && <div><button type="button" className="ekey go" style={small} disabled={busy || !sig} onClick={() => run('/api/episodes/visibility', { episodeId: ep.id, public: true, ...sig }, 'Now public.')}>Sign and make public</button></div>}
                </div>
              )}
              {m === 'delete' && (
                <div style={{ marginTop: 8, display: 'grid', gap: 6 }}>
                  <p style={{ margin: 0, fontSize: 13, fontWeight: 600 }}>This asks the E-board to delete the show and its audio. It stays up until they approve.</p>
                  <label style={{ fontSize: 13, fontWeight: 700 }}>Why? (optional)<input style={field} value={reason} maxLength={300} onChange={e => setReason(e.target.value)} /></label>
                  <div style={{ display: 'flex', gap: 8 }}><button type="button" className="ekey go" style={small} disabled={busy} onClick={() => run('/api/episodes/delete-request', { episodeId: ep.id, reason }, 'Asked the E-board to delete it.')}>Send request</button><button type="button" className="ekey" style={small} onClick={() => setMode(null)}>Cancel</button></div>
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
