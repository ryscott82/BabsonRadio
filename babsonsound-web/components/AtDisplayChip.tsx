'use client'

import { useEffect, useState } from 'react'
import { api } from '@/lib/auth'
import { useAuth } from '@/contexts/AuthContext'
import { getAt, joinedToday, markJoined } from '@/lib/atDisplay'

/**
 * "At The Foundry": shown when this phone was scanned from a named screen in the last 12 hours. Signed in, it tells the server once a day
 * that this person is at that screen (it counts for the screen and for today's listeners). Their reactions already rain on every board.
 */
export default function AtDisplayChip() {
  const { user, loading } = useAuth()
  const [at, setAt] = useState<{ id: string; name: string } | null>(null)
  const [here, setHere] = useState<number | null>(null)
  useEffect(() => { queueMicrotask(() => setAt(getAt())) }, [])
  const uid = user?.uid
  useEffect(() => {
    if (!at || loading || !uid || joinedToday(at.id)) return
    api<{ hereToday: number }>('/api/displays/join', { id: at.id }).then(r => { markJoined(at.id); setHere(r.hereToday) }).catch(() => {})
  }, [at, loading, uid])
  if (!at) return null
  return (
    <p className="text-sm text-br-dk-text mt-3 flex items-center gap-2" role="status">
      <span aria-hidden>📍</span>
      <span><strong>At {at.name}.</strong> {uid ? 'Your reactions show on its screen.' : 'Sign in to react on its screen.'}{here ? ` ${here} here today.` : ''}</span>
    </p>
  )
}
