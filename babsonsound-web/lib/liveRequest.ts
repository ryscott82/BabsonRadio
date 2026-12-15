// "Request to go live": a trained member in the studio with no show booked asks the E-board and admins for permission to go live.
// One request per studio sign-in (the booth session). Pure helpers here (tested); Firestore in lib/server/liveRequest.ts.

/** A request nobody answered stops counting after this long (the member can ask again). */
export const LIVE_REQUEST_WAIT_MS = 30 * 60_000
/** A yes lasts this long, and only for that sign-in. */
export const LIVE_ALLOW_MS = 4 * 3_600_000
/** Asking again within this long does not send the staff another push. */
export const LIVE_REQUEST_RENOTIFY_MS = 10 * 60_000
/** How often the booth checks for an answer while it waits. */
export const LIVE_REQUEST_POLL_MS = 5_000

export type LiveRequestStatus = 'none' | 'pending' | 'allowed' | 'denied'
export interface LiveRequestDoc { uid: string; status: 'pending' | 'allowed' | 'denied'; at: number; decidedAt?: number; until?: number; byName?: string }

/** Where a sign-in's request stands now. An unanswered request older than the wait, or a yes past its time, counts as none. */
export function requestState(d: LiveRequestDoc | null, uid: string, now: number): LiveRequestStatus {
  if (!d || d.uid !== uid) return 'none'
  if (d.status === 'pending') return now - d.at < LIVE_REQUEST_WAIT_MS ? 'pending' : 'none'
  if (d.status === 'allowed') return (d.until ?? 0) > now ? 'allowed' : 'none'
  return 'denied'
}

/** Who may ask: signed in with the radio training, and not already allowed to go live. */
export const mayRequest = (o: { canGoLive: boolean; radio: boolean; level: string }) => !o.canGoLive && o.radio && o.level !== 'guest'

/** The two lines on the booth's small key. */
export function requestKey(st: LiveRequestStatus | 'sending', canRequest: boolean): { main: string; sub: string; disabled: boolean } {
  if (!canRequest) return { main: 'Go live', sub: 'Training needed', disabled: true }
  if (st === 'sending') return { main: 'Asking…', sub: '', disabled: true }
  if (st === 'pending') return { main: 'Asked', sub: 'Waiting for E-board', disabled: true }
  if (st === 'denied') return { main: 'Request denied', sub: 'Tap to ask again', disabled: false }
  return { main: 'Request to go live', sub: 'Asks the E-board', disabled: false }
}

/** The push the staff get. */
export const requestPush = (name: string) => ({ title: 'Request to go live', body: `${name} is in the studio with no show booked and wants to go live. Open Admin to allow it.` })
