// Episode addresses people can read (Ryan, Dec 28): babsonradio.com/episode/<show>/<episode>/<short id>. The short id (the first 8 characters of
// the episode's id) is what finds it, so a renamed show or episode never breaks an old link, and /episode/<short id> alone works too.
// While a recorded show plays on any other page, the address keeps ?ep=<short id>~<show>, so a copied link still brings the show along.

export const SHORT_LEN = 8
export const EP_PARAM = 'ep'

const slug = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48)
export const shortOf = (id: string) => id.slice(0, SHORT_LEN)

/** /episode/house-jazz/late-night-mix/ab12cd34 (empty names are left out). */
export function episodePath(e: { id: string; showName?: string; title?: string }): string {
  const show = slug(e.showName ?? ''), title = slug(e.title ?? '')
  const parts = [show, title && title !== show ? title : ''].filter(Boolean)
  return `/episode/${[...parts, encodeURIComponent(shortOf(e.id))].join('/')}`
}

/** The id or short id from /episode/... segments: always the last one. */
export const idFromSegments = (parts: string[]): string => decodeURIComponent(parts[parts.length - 1] ?? '')

/** ?ep= value for other pages: ab12cd34~house-jazz. */
export const epParamOf = (e: { id: string; showName?: string }) => [shortOf(e.id), slug(e.showName ?? '')].filter(Boolean).join('~')
export const idFromParam = (v: string | null): string => (v ?? '').split('~')[0]

/** Whether a path belongs to the episode page (the record player lives there and on the home page). */
export const isEpisodePath = (p: string) => p === '/episode' || p.startsWith('/episode/')
