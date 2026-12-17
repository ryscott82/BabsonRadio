'use client'

import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '@/contexts/AuthContext'
import { api, apiGet } from '@/lib/auth'

interface Wish { id: string; name: string; text: string; status: 'new' | 'done'; at: number }

// Songs members want on the booth PC (from "Add your songs" on the Studio page). Tick one once it is on the PC. Admins.
export default function SongWishesPage() {
  const { isAdmin, loading } = useAuth()
  const [wishes, setWishes] = useState<Wish[] | null>(null)
  const [err, setErr] = useState('')
  const load = useCallback(() => { apiGet<{ wishes: Wish[] }>('/api/admin/song-wishes').then(r => setWishes(r.wishes)).catch(e => setErr(e instanceof Error ? e.message : 'Could not load the songs.')) }, [])
  useEffect(() => { if (isAdmin) queueMicrotask(load) }, [isAdmin, load])
  if (loading || !isAdmin) return <div className="min-h-[60vh]" />
  const mark = (w: Wish) => api('/api/admin/song-wishes', { id: w.id, status: w.status === 'done' ? 'new' : 'done' }).then(load).catch(e => setErr(e instanceof Error ? e.message : 'Could not save.'))
  const open = (wishes ?? []).filter(w => w.status === 'new')
  return (
    <div className="px-5 lg:px-8 py-6 max-w-4xl">
      <h1 className="text-3xl font-bold mb-2">Song requests for the booth PC</h1>
      <p className="mb-4">Songs members asked for, minus the ones already on the PC. Tick a song once you have added it.</p>
      {err && <p role="alert" className="text-red-600">{err}</p>}
      {wishes === null ? <p>Loading…</p> : wishes.length === 0 ? <p>No requests yet.</p> : (
        <>
          <p className="mb-2 font-semibold">{open.length} to add</p>
          <ul className="divide-y divide-white/20">
            {wishes.map(w => (
              <li key={w.id} className="py-2 flex items-center gap-3">
                <input type="checkbox" checked={w.status === 'done'} onChange={() => mark(w)} aria-label={`${w.text} is on the booth PC`} />
                <span className={w.status === 'done' ? 'line-through opacity-60' : ''}>{w.text}</span>
                <span className="ml-auto text-sm opacity-70">{w.name} · {new Date(w.at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}
