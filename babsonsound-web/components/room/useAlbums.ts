'use client'

import { useEffect, useState } from 'react'
import { apiGet, apiGetPublic } from '@/lib/auth'
import { useAuth } from '@/contexts/AuthContext'
import type { AlbumCard } from '@/lib/albumPicks'

const memo = new Map<string, AlbumCard[]>()

/** Albums from /api/albums: the Albums tab (yours first when signed in), or `shelf` covers for the records on the shelves. */
export function useAlbums(shelf = 0): AlbumCard[] | null {
  const { user, loading } = useAuth()
  const key = shelf ? `shelf:${shelf}` : `tab:${user?.uid ?? ''}`
  const [list, setList] = useState<AlbumCard[] | null>(() => memo.get(key) ?? null)
  useEffect(() => {
    if (loading && !shelf) return
    let live = true
    const get = shelf ? apiGetPublic<{ albums: AlbumCard[] }>(`/api/albums?shelf=${shelf}`) : (user ? apiGet : apiGetPublic)<{ albums: AlbumCard[] }>('/api/albums')
    get.then(r => { memo.set(key, r.albums); if (live) setList(r.albums) }).catch(() => { if (live) setList(l => l ?? []) })
    return () => { live = false }
  }, [key, loading, shelf, user])
  return list
}
