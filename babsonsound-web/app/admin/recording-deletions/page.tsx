'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '@/contexts/AuthContext'
import { api, apiGet } from '@/lib/auth'
import { mmss } from '@/lib/membersPage'

interface Item { id: string; title: string; requestedBy: string; reason: string; at: number; visibility: string; duration: number }

// Hosts ask to delete a recorded show from the Members page; E-board and Admins approve or decline here. Approving removes it from the library and AzuraCast.
export default function RecordingDeletionsPage() {
  const { user, isDirector, loading } = useAuth()
  const router = useRouter()
  const [rows, setRows] = useState<Item[]>([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState('')
  useEffect(() => { if (!loading && (!user || !isDirector)) router.replace('/') }, [loading, user, isDirector, router])
  const load = useCallback(async () => {
    try { setRows((await apiGet<{ items: Item[] }>('/api/admin/recording-deletions')).items) } catch (e) { setError(e instanceof Error ? e.message : 'Could not load.') }
  }, [])
  useEffect(() => { if (user && isDirector) queueMicrotask(load) }, [user, isDirector, load])
  async function act(id: string, action: 'approve' | 'deny') {
    if (action === 'approve' && !window.confirm('Delete this recording for good? The audio is removed from AzuraCast.')) return
    setBusy(id); setError('')
    try { await api('/api/admin/recording-deletions', { episodeId: id, action }); await load() } catch (e) { setError(e instanceof Error ? e.message : 'Could not save.') }
    setBusy('')
  }
  if (loading || !user || !isDirector) return <div className="min-h-[60vh]" />
  const btn = 'rounded-md border border-br-dk-border px-2.5 py-1 text-xs text-br-dk-text hover:text-br-gold disabled:opacity-40'
  return (
    <div className="min-h-screen">
      <div className="px-5 lg:px-8 py-6 space-y-4">
        <div className="flex items-baseline gap-3 border-b border-br-dk-border pb-3">
          <Link href="/eboard/shows" className="text-br-dk-sub text-xs">Shows</Link>
          <h1 className="text-br-dk-text text-base font-semibold">Recording deletions</h1>
          <span className="text-xs text-br-dk-sub ml-auto">{rows.length} waiting</span>
        </div>
        {error && <p className="text-sm text-br-red">{error}</p>}
        <ul className="divide-y divide-br-dk-border sk-raised">
          {rows.map(r => (
            <li key={r.id} className="p-3 flex flex-wrap items-center gap-x-4 gap-y-2">
              <div className="min-w-0 flex-1">
                <p className="text-sm text-br-dk-text truncate">{r.title} <span className="text-xs text-br-dk-sub">{r.visibility === 'public' ? 'Public' : 'Students only'}{r.duration ? ` · ${mmss(r.duration)}` : ''}</span></p>
                <p className="text-xs text-br-dk-sub">{r.requestedBy} asked {new Date(r.at).toLocaleDateString()}{r.reason ? `: ${r.reason}` : ''} · <Link href={`/episode/${r.id}`} className="text-br-gold">Listen</Link></p>
              </div>
              <div className="flex gap-2">
                <button className={`${btn} text-br-gold border-br-gold`} disabled={busy === r.id} onClick={() => act(r.id, 'approve')}>Delete it</button>
                <button className={btn} disabled={busy === r.id} onClick={() => act(r.id, 'deny')}>Keep it</button>
              </div>
            </li>
          ))}
          {!rows.length && <li className="p-4 text-sm text-br-dk-sub">No requests.</li>}
        </ul>
      </div>
    </div>
  )
}
