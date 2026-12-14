'use client'

import { useSyncExternalStore, type ReactNode } from 'react'

// Wide windows (800 px and up: computers, landscape tablets and 11-inch portrait iPads, Ryan Dec 14; the 744 px iPad mini keeps the column) get the listening room; phones and small windows get the plain pages.
// The pages render both and CSS shows one (components/room/room.css). Anything that plays audio or polls is mounted on one side only,
// using this. The server and the first paint say "not wide", so the phone layout never waits for it.
const QUERY = '(min-width: 800px)'

function subscribe(cb: () => void) {
  const q = window.matchMedia(QUERY)
  q.addEventListener('change', cb)
  return () => q.removeEventListener('change', cb)
}

export function useRoomWide(): boolean {
  return useSyncExternalStore(subscribe, () => window.matchMedia(QUERY).matches, () => false)
}

/** Renders its children only on wide windows (after the page has loaded). */
export function RoomOnly({ children }: { children: ReactNode }) {
  return useRoomWide() ? children : null
}

/** Renders its children only below the wide size. */
export function NarrowOnly({ children }: { children: ReactNode }) {
  return useRoomWide() ? null : children
}
