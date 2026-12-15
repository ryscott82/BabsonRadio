/** Playlists the Auto DJ sync must never schedule or switch off: the always-on safety net that plays when nothing is scheduled. */
export const PROTECTED_PLAYLIST_PREFIXES = ['backup (always on)']

export function isProtectedPlaylist(name: string): boolean {
  const n = name.trim().toLowerCase()
  return PROTECTED_PLAYLIST_PREFIXES.some(p => n.startsWith(p))
}
