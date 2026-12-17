// "Add your songs": members tell us which songs they want on the booth PC. This is the logic with no server or React:
// cleaning a request, matching it against the booth PC's library list, and searching that list.

export interface LibSong { a: string; t: string; al?: string }

const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
/** Parenthetical tags ("(Remastered)", "[feat. X]") and "feat." tails don't change which song it is. */
const core = (s: string) => fold(s.replace(/[([][^)\]]*[)\]]/g, ' ').replace(/\b(feat|ft)\.?\s.*$/i, ' '))

export const songKey = (artist: string, title: string) => core(artist) + '|' + core(title)

/** One request line: "Artist - Song", "Song by Artist" or just a song/artist. Returns null when there is nothing usable. */
export function parseWish(line: string): { artist: string; title: string; text: string } | null {
  const text = line.replace(/\s+/g, ' ').trim().slice(0, 140)
  if (text.length < 2) return null
  let m = text.match(/^(.{1,70}?)\s+[-–—]\s+(.{1,70})$/)
  if (m) return { artist: m[1].trim(), title: m[2].trim(), text }
  m = text.match(/^(.{1,70}?)\s+by\s+(.{1,70})$/i)
  if (m) return { artist: m[2].trim(), title: m[1].trim(), text }
  return { artist: '', title: text, text }
}

/** Split pasted text (one song per line, or commas/semicolons) into at most `max` wishes, without repeats. */
export function parseWishes(raw: string, max = 25) {
  const seen = new Set<string>(), out: NonNullable<ReturnType<typeof parseWish>>[] = []
  for (const part of raw.split(/\n|;/)) {
    const w = parseWish(part)
    if (!w) continue
    const k = fold(w.text)
    if (seen.has(k)) continue
    seen.add(k); out.push(w)
    if (out.length >= max) break
  }
  return out
}

/** Is this request already in the library list? An artist given must match too. */
export function inLibrary(list: LibSong[], w: { artist: string; title: string }): boolean {
  const t = core(w.title), a = core(w.artist)
  if (!t) return false
  return list.some(s => core(s.t) === t && (!a || core(s.a) === a || core(s.a).includes(a) || a.includes(core(s.a))))
}

/** Search the library list: every word must appear in the artist, title or album. Starts-with matches first. Returns at most `limit`. */
export function searchSongs(list: LibSong[], q: string, limit = 40): LibSong[] {
  const words = fold(q).split(' ').filter(Boolean)
  if (!words.length) return []
  const scored: [number, LibSong][] = []
  for (const s of list) {
    const hay = fold(`${s.a} ${s.t} ${s.al ?? ''}`)
    if (!words.every(w => hay.includes(w))) continue
    const t = fold(s.t), a = fold(s.a)
    scored.push([(t.startsWith(words[0]) ? 0 : a.startsWith(words[0]) ? 1 : 2), s])
  }
  scored.sort((x, y) => x[0] - y[0] || x[1].a.localeCompare(y[1].a) || x[1].t.localeCompare(y[1].t))
  return scored.slice(0, limit).map(x => x[1])
}

/** Clean a library list the PC sent: trims, caps lengths, drops empties and repeats. */
export function cleanLibrary(raw: unknown, max = 60000): LibSong[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>(), out: LibSong[] = []
  for (const r of raw) {
    if (!r || typeof r !== 'object') continue
    const o = r as Record<string, unknown>
    const t = typeof o.t === 'string' ? o.t.trim().slice(0, 120) : '', a = typeof o.a === 'string' ? o.a.trim().slice(0, 100) : ''
    if (!t) continue
    const al = typeof o.al === 'string' ? o.al.trim().slice(0, 100) : ''
    const k = songKey(a, t)
    if (seen.has(k)) continue
    seen.add(k); out.push(al ? { a, t, al } : { a, t })
    if (out.length >= max) break
  }
  return out
}
