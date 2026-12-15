// Shortens a track title or artist for tight spots like the Next line on the music card: drops bracketed extras ("(feat. X)", "[Remastered]"),
// trailing version notes ("- 2011 Remaster", "- Radio Edit") and featured artists, so only the plain title and main artist are left.

const VERSION = /\s+[-–—]\s+(?:\d{4}\s+)?(?:remaster(?:ed)?|remix|radio edit|single version|album version|mono|stereo|live|acoustic|deluxe|bonus track|edit|version)\b.*$/i
const FEAT = /\s+(?:feat\.?|ft\.?|featuring)\s+.*$/i

export function shortTitle(s: string): string {
  const t = s.replace(/\s*[(\[][^)\]]*[)\]]/g, '').replace(VERSION, '').replace(FEAT, '').replace(/\s{2,}/g, ' ').trim()
  return t || s.trim()
}

export function shortArtist(s: string): string {
  const t = s.replace(FEAT, '').trim()
  return t || s.trim()
}
