'use client'

import { useSyncExternalStore } from 'react'

// Full-screen view (Ryan, Dec 28): the room without the top bar and footer, a little bigger (the browser's own full screen where it has one),
// with a QR code so people watching the stream on a big screen can join. The QR carries the viewer's invite link (lib/referrals.ts).
let on = false
const subs = new Set<() => void>()
const emit = () => subs.forEach(f => f())

function apply(v: boolean) {
  on = v
  document.documentElement.toggleAttribute('data-full', v)
  emit()
}

export function enterFull() {
  apply(true)
  window.scrollTo({ top: 0 })
  const el = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => void }
  try { void (el.requestFullscreen?.() ?? el.webkitRequestFullscreen?.()) } catch { /* iPhone: no browser full screen, the bar still hides */ }
}
export function exitFull() {
  apply(false)
  try { if (document.fullscreenElement) void document.exitFullscreen() } catch { /* nothing to leave */ }
}

let hooked = false
function hook() {
  if (hooked || typeof document === 'undefined') return
  hooked = true
  // Leaving the browser's full screen (Esc) leaves the full view too.
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && on) apply(false) })
  window.addEventListener('keydown', e => { if (e.key === 'Escape' && on) exitFull() })
}

export function useFullView(): boolean {
  return useSyncExternalStore(f => { hook(); subs.add(f); return () => { subs.delete(f) } }, () => on, () => false)
}
