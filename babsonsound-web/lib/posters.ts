'use client'
// The poster shop: posters people hang in their own room. Phase 1 keeps them in this browser (localStorage); uploads and account sync come with Settings.
import { useCallback, useEffect, useState } from 'react'
import catalog from './posterCatalog.json'
import { apiGetPublic } from './auth'
import type { StationPoster } from './stationPosters'

export interface PosterArt { id: string; src: string; title: string; /** height / width */ ar: number }
/** What the shop sells: lib/posterCatalog.json (image files live in public/room/posters, in the repo; members cannot upload). ar is height / width. */
export const SHOP: PosterArt[] = catalog

export interface Poster { id: string; art: string; src: string; ar: number; page: string; x: number; y: number; w: number; /** unused: posters always hang on the back wall, behind everything (kept so older saved layouts still load) */ front: boolean }

const KEY = 'br-posters-v1'
const read = (): Poster[] => { try { const v = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(v) ? v.map((q: Poster) => ({ ...q, front: false })) : [] } catch { return [] } }
const write = (p: Poster[]) => { try { localStorage.setItem(KEY, JSON.stringify(p)) } catch { /* private mode: lasts for this visit only */ } }

export const POSTER_MIN = 70, POSTER_MAX = 520

/** The room's posters, with add / move / resize / remove. Saved as they change. They hang in the same spot on every page (Ryan, Dec 14); `page` only records where one was first hung. */
export function usePosters(page: string) {
  const [all, setAll] = useState<Poster[]>([])
  useEffect(() => { queueMicrotask(() => setAll(read())) }, [])
  const commit = useCallback((fn: (p: Poster[]) => Poster[]) => setAll(cur => { const n = fn(cur); write(n); return n }), [])
  const add = (art: PosterArt, x: number, y: number) => {
    const id = `${art.id}-${Date.now().toString(36)}`
    commit(p => [...p, { id, art: art.id, src: art.src, ar: art.ar, page, x, y, w: 200, front: false }])
    return id
  }
  const patch = (id: string, v: Partial<Poster>) => commit(p => p.map(q => (q.id === id ? { ...q, ...v } : q)))
  const remove = (id: string) => commit(p => p.filter(q => q.id !== id))
  return { posters: all, add, patch, remove }
}
export type PosterStore = ReturnType<typeof usePosters>

let stationCache: StationPoster[] | null = null
/** Babson Sound's own posters for the top left shelf (published by the E-board). Fetched once per visit, without the sign-in header so the edge can cache it. */
export function useStationPosters(): StationPoster[] {
  const [list, setList] = useState<StationPoster[]>(stationCache ?? [])
  useEffect(() => {
    if (stationCache) return
    apiGetPublic<{ posters: StationPoster[] }>('/api/posters').then(r => { stationCache = r.posters; setList(r.posters) }).catch(() => {})
  }, [])
  return list
}
