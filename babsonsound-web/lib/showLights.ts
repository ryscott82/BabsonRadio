// Which room lights a show gets, decided by its category (hosts no longer pick). Music shows get the album-color lights at night; talk-style
// shows get the normal lights. Anything else (or no category) follows the station setting.
const TALK = new Set(['talk', 'interview', 'news', 'podcast'])
export function lightsFor(category: string | undefined | null, fallback: boolean): boolean {
  const c = String(category ?? '').trim().toLowerCase()
  if (c === 'music') return true
  if (TALK.has(c)) return false
  return fallback
}
