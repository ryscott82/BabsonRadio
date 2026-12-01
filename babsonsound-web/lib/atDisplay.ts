import { readAt, validDisplayId, cleanDisplayName, type AtDisplay } from './displays'

// What this browser remembers about screens. "br-at": the screen this phone was scanned at (fades after 12 hours). "br-board-display": the name given to
// the screen this browser shows the full-screen board on. "br-at-joined": the screen and day we already told the server about.
const AT = 'br-at', BOARD = 'br-board-display', JOINED = 'br-at-joined'

function read(key: string): unknown { try { return JSON.parse(localStorage.getItem(key) || 'null') } catch { return null } }
function write(key: string, v: unknown) { try { localStorage.setItem(key, JSON.stringify(v)) } catch { /* storage blocked: it just is not remembered */ } }

export const getAt = (now = Date.now()): AtDisplay | null => readAt(read(AT), now)
export const setAt = (id: string, name: string, now = Date.now()) => write(AT, { id, name, at: now })

export function getBoardDisplay(): { id: string; name: string } | null {
  const o = read(BOARD) as { id?: unknown; name?: unknown } | null
  const name = cleanDisplayName(o?.name)
  return o && validDisplayId(o.id) && name ? { id: o.id, name } : null
}
export const setBoardDisplay = (d: { id: string; name: string }) => write(BOARD, d)

const today = () => new Date().toLocaleDateString('en-CA')
export const joinedToday = (id: string) => read(JOINED) === `${id}:${today()}`
export const markJoined = (id: string) => write(JOINED, `${id}:${today()}`)
