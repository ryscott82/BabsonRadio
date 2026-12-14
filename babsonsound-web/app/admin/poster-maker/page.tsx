'use client'

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/contexts/AuthContext'
import { api, apiGet } from '@/lib/auth'
import { uploadImage } from '@/lib/image'
import {
  autoTexture, NO_VIEW, canvasJpeg, canvasPng, defaultFonts, effectiveColors, EFFECT_PRESETS, MAX_INFO, pdfFromCanvas, renderPoster, sizeOf, TEXTURE_FILES, TEXTURES,
  type BlockType, type CardFrame, type Colorway, type Format, type Hit, type LayerId, type Layout, type Look, type PosterFont, type PosterSpec,
} from '@/lib/posterMaker'
import { LINEUP_STYLES, MAX_HEADLINERS, MAX_OPENERS, defaultLineup, newSeed, type LineupTint } from '@/lib/lineup'
import { loadStockPhotos, type StockPhoto } from '@/lib/posterStock'
import { eventBoxes, eventCorners, parseTypedWhen, type PosterEvent } from '@/lib/posterEvent'
import { eventSlug, exportBlockers } from '@/lib/posterRules'
import { suggest, type Suggestion } from '@/lib/posterSuggest'
import { advise } from '@/lib/posterAdvice'
import { ACCENTS, EXTRA_ACCENTS, accentHex, accentOf, accentPatch, type AccentId } from '@/lib/posterAccent'
import { eventProblem, toInput } from '@/lib/strikesAdmin'
import { BRAND_COLORS, shuffleSpec, type Background } from '@/lib/posterShuffle'

interface Pub { id: string; title: string; imageUrl: string; ar: number; createdAt: number; expiresAt: number; active: boolean; showing: boolean }
interface Snap { sp: PosterSpec; bg: Background }

const START: PosterSpec = {
  look: 'sound', format: 'post', colorway: 'dark', layout: 'stack', kicker: 'Babson Sound presents', title: 'Open\nMic Night', subtitle: 'Come play, read or just listen', body: '',
  block: {
    type: 'info', info: [{ label: 'When', value: 'Thu, Dec 11' }, { label: 'Time', value: '7 pm' }, { label: 'Where', value: 'Reynolds Campus Center' }],
    list: ['Stream live music', 'Meet the crew'], steps: [{ title: 'Get trained', text: '' }, { title: 'Book a slot', text: '' }, { title: 'Go live', text: '' }], roles: [{ name: 'Host', text: 'Runs the show' }, { name: 'Producer', text: 'Keeps it on time' }],
  },
  cta: { text: '', sub: '' }, trainingLine: false, texture: 'auto', photo: null, tint: 'green', strength: 0.9, card: null, cardTint: 'none', cardStrength: 0.8, cardBrightness: 0, cardContrast: 0, cardFrame: 'white',
  beaver: true, eq: true, tilt: true,
  lcd: { on: true, big: 'On air', bigLive: true, topLeft: 'Studio booth', topRight: 'Studio booth', bottomLeft: 'Your show', bottomRight: 'with you', sideLabel: 'Time remaining', sideValue: '50:00' },
  corners: { date: '', time: '', bottomLeft: '', bottomRight: '' }, lineup: { ...defaultLineup(), headliners: ['First Headliner', 'Second Headliner', 'Third Headliner'], openers: ['First Opener', 'Second Opener'], details: { date: '', timePlace: '', url: 'babsonradio.com/events' } }, effects: EFFECT_PRESETS.none, qrUrl: '', qrLabel: '',
  fonts: defaultFonts('sound'), inkColor: null, accentColor: null, shadowColor: null, moves: {}, hidden: {}, brightness: 0, contrast: 0,
}
const COLS = 12, ROWS = 16 // the layout grid that moving and resizing snaps to

const LAYER_NAMES: Record<LayerId, string> = { kicker: 'Small line', title: 'Title', subtitle: 'What it is', body: 'More words', block: 'Boxes', cta: 'Button line', card: 'Photo card', lcd: 'On Air sticker', training: 'Training line', footer: 'Logo and footer', beaver: 'Beaver sticker', eq: 'Level meter' }
const FRAMES: [CardFrame, string][] = [['white', 'White'], ['black', 'Black'], ['polaroid', 'Polaroid'], ['none', 'None']]
const FORMAT_NAMES: [Format, string][] = [['post', 'Instagram post (4:5)'], ['story', 'Story (9:16)'], ['print', 'Print poster (8.5 x 11)']]

const PAPER = '#f7f4ed', INK = '#121211', DK = '#173d1c', GREEN = '#2fa36f'
const field = 'w-full rounded-[8px] border border-[#12121144] bg-white px-2.5 min-h-9 text-sm text-[#121211]'
const btn = 'pp inline-flex items-center justify-center min-h-9 px-3.5 py-1 rounded-[8px] border border-[#12121166] bg-white text-[#121211] text-sm text-center leading-tight disabled:opacity-40'
const btnPrimary = 'pp inline-flex items-center justify-center min-h-10 px-5 rounded-[8px] bg-[#173d1c] text-[#f7f4ed] border border-[#173d1c] text-base font-semibold text-center leading-tight py-1 disabled:opacity-40'

function Pick<T extends string>({ v, set, opts }: { v: T; set: (v: T) => void; opts: [T, string][] }) {
  return <div className="flex flex-wrap gap-1">{opts.map(([k, l]) => (
    <button key={k} type="button" onClick={() => set(k)} aria-pressed={v === k} className={`pp px-2.5 min-h-8 rounded-[8px] border text-sm ${v === k ? 'bg-[#173d1c] text-[#f7f4ed] border-[#173d1c]' : 'bg-white text-[#121211] border-[#12121166]'}`}>{l}</button>
  ))}</div>
}
const Group = ({ title, children }: { title: string; children: ReactNode }) => <div className="space-y-1.5 pb-4"><p className="text-xs opacity-70">{title}</p>{children}</div>
const Icon = ({ d }: { d: string }) => <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
function Check({ on, set, children }: { on: boolean; set: (v: boolean) => void; children: ReactNode }) {
  return <label className="flex items-center gap-2 min-h-8 text-sm"><input type="checkbox" className="w-4 h-4" checked={on} onChange={e => set(e.target.checked)} />{children}</label>
}
/** The brand colors; the one the poster really uses right now is highlighted (there is no separate "own" button). */
function Colors({ value, set, label, only }: { value: string; set: (v: string) => void; label: string; only?: string[] }) {
  return (
    <div className="flex flex-wrap gap-1 items-center" role="group" aria-label={label}>
      {BRAND_COLORS.filter(c => !only || only.includes(c.hex.toLowerCase())).map(c => {
        const on = value.toLowerCase() === c.hex.toLowerCase()
        return (
          <button key={c.hex} type="button" title={c.name} aria-label={c.name} aria-pressed={on} onClick={() => set(c.hex)}
            className="pp w-7 h-7 rounded-full" style={{ background: c.hex, border: '2px solid #12121144', outline: on ? `3px solid ${DK}` : 'none', outlineOffset: 2 }} />
        )
      })}
    </div>
  )
}
/** The middle brightness (0 to 1, WCAG relative luminance) of the picture behind a piece of text, read from the drawn poster. Text covers less than half of its box, so the middle value is the background. */
function lumBehind(c: HTMLCanvasElement, hit?: Hit): number | undefined {
  if (!hit || hit.w < 4 || hit.h < 4) return undefined
  const t = document.createElement('canvas'), k = Math.min(1, 48 / hit.w); t.width = Math.max(2, Math.round(hit.w * k)); t.height = Math.max(2, Math.round(hit.h * k))
  const x = t.getContext('2d', { willReadFrequently: true }); if (!x) return undefined
  x.drawImage(c, hit.x, hit.y, hit.w, hit.h, 0, 0, t.width, t.height)
  const a = x.getImageData(0, 0, t.width, t.height).data, ls: number[] = []
  const lin = (v: number) => { const q = v / 255; return q <= 0.03928 ? q / 12.92 : ((q + 0.055) / 1.055) ** 2.4 }
  for (let i = 0; i < a.length; i += 4) ls.push(0.2126 * lin(a[i]) + 0.7152 * lin(a[i + 1]) + 0.0722 * lin(a[i + 2]))
  ls.sort((p, q) => p - q); return ls[Math.floor(ls.length / 2)]
}
/** Nearest grid line for any of the edges within a small reach: how far to move, and which line (in poster pixels) it landed on. */
function snapTo(edges: number[], n: number, size: number, reach = 0.015): { adj: number; line: number | null } {
  let best = size * reach, adj = 0, line: number | null = null
  for (const e of edges) for (let k = 0; k <= n; k++) { const t = k * size / n, d = Math.abs(e - t); if (d < best) { best = d; adj = t - e; line = t } }
  return { adj, line }
}
function Slider({ v, set, label }: { v: number; set: (v: number) => void; label: string }) {
  return <label className="block text-sm">{label}<input type="range" className="w-full" min={0} max={1} step={0.05} value={v} onChange={e => set(Number(e.target.value))} /></label>
}
type Step = 'vibe' | 'colors' | 'text' | 'photos' | 'extras'

/** Where babsonradio.com/qr1 sends people: the main address, and this poster's own event address (so a printed poster never needs reprinting). */
function QrTargets({ event }: { event: string }) {
  const [d, setD] = useState<{ target: string; events: Record<string, string>; scans: Record<string, number> } | null>(null)
  const [main, setMain] = useState('')
  const [own, setOwn] = useState('')
  const [note, setNote] = useState('')
  const load = useCallback(() => apiGet<NonNullable<typeof d>>('/api/admin/qr').then(r => { setD(r); setMain(r.target); setOwn(r.events[event] ?? '') }).catch(e => setNote(e instanceof Error ? e.message : 'Could not load.')), [event])
  useEffect(() => { queueMicrotask(load) }, [load])
  const save = async (body: Record<string, unknown>) => { setNote(''); try { await api('/api/admin/qr', body); setNote('Saved.'); await load() } catch (e) { setNote(e instanceof Error ? e.message : 'Could not save.') } }
  if (!d) return note ? <p className="text-xs opacity-70">{note}</p> : null
  return (
    <div className="space-y-2 text-sm">
      <p className="text-xs opacity-70">Scanning opens babsonradio.com/qr1{event ? `?e=${event}` : ''}. Change where it goes any time, even after printing.</p>
      <label className="block">Everything goes to<input className={field} value={main} onChange={e => setMain(e.target.value)} /></label>
      <button type="button" className={btn} onClick={() => save({ target: main })}>Save</button>
      {event && <>
        <label className="block">Only this event ({event}) goes to<input className={field} placeholder="Blank: the address above" value={own} onChange={e => setOwn(e.target.value)} /></label>
        <button type="button" className={btn} onClick={() => save({ event, url: own })}>Save for this event</button>
        <p className="text-xs opacity-70">Scans so far: {d.scans[event] ?? 0}</p>
      </>}
      {note && <p role="status" className="text-xs">{note}</p>}
    </div>
  )
}

// Poster maker: one page for posters, Instagram posts and stories. Design options on the left, words on the right, the poster in the middle.
export default function PosterMakerPage() {
  const { user, isDirector: isDir, isArts, loading } = useAuth()
  const isDirector = isDir || isArts // E-board, BabsonARTS and Admins
  const router = useRouter()
  const [h, setH] = useState<{ past: Snap[]; cur: Snap; future: Snap[] }>({ past: [], cur: { sp: START, bg: { kind: 'none' } }, future: [] })
  const sp = h.cur.sp, bg = h.cur.bg
  const [step, setStep] = useState<Step>('vibe')
  const [sheet, setSheet] = useState(true)
  const [shareOpen, setShareOpen] = useState(false)
  const [pubOpen, setPubOpen] = useState(false)
  const [warn, setWarn] = useState<string[]>([])
  const [hits, setHits] = useState<{ hits: Hit[]; w: number; h: number }>({ hits: [], w: 1080, h: 1350 })
  const [sel, setSel] = useState<LayerId | null>(null)
  const [guides, setGuides] = useState<{ x: number[]; y: number[] }>({ x: [], y: [] })
  const [snap, setSnap] = useState(true)
  const [dragging, setDragging] = useState(false)
  const [stock, setStock] = useState<StockPhoto[]>([])
  const [cardStock, setCardStock] = useState('')
  const [dismissed, setDismissed] = useState<string[]>([])
  const [ev, setEv] = useState<PosterEvent | null>(null)
  const [evOpen, setEvOpen] = useState(false)
  const [evList, setEvList] = useState<PosterEvent[] | null>(null)
  const [nd, setNd] = useState({ title: '', start: '', end: '', place: '' })
  const [evErr, setEvErr] = useState('')
  const [sugOpen, setSugOpen] = useState(false)
  const [bgLum, setBgLum] = useState<{ title?: number; subtitle?: number }>({})
  const [all, setAll] = useState<{ open: boolean; imgs: { f: Format; url: string }[] }>({ open: false, imgs: [] })
  const [pubs, setPubs] = useState<Pub[]>([])
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')
  const [ig, setIg] = useState<{ open: boolean; ready: boolean | null; caption: string; busy: boolean; note: string; preview: string }>({ open: false, ready: null, caption: '', busy: false, note: '', preview: '' })
  const cv = useRef<HTMLCanvasElement>(null)
  const lastKey = useRef(''), lastT = useRef(0)
  const drag = useRef<null | { mode: 'move' | 'size'; id: LayerId; px: number; py: number; start: Snap; box: Hit; scale0: number; dx0: number; dy0: number }>(null)

  const commit = useCallback((fn: (s: Snap) => Snap, key?: string) => {
    const now = Date.now(), co = !!key && key === lastKey.current && now - lastT.current < 900
    lastKey.current = key ?? ''; lastT.current = now
    setH(p => { const next = fn(p.cur); return co ? { ...p, cur: next } : { past: [...p.past.slice(-60), p.cur], cur: next, future: [] } })
  }, [])
  const live = (fn: (s: Snap) => Snap) => setH(p => ({ ...p, cur: fn(p.cur) }))
  const set = <K extends keyof PosterSpec>(k: K, v: PosterSpec[K]) => commit(s => ({ ...s, sp: { ...s.sp, [k]: v } }), String(k))
  const setBlock = (p: Partial<PosterSpec['block']>) => commit(s => ({ ...s, sp: { ...s.sp, block: { ...s.sp.block, ...p } } }), 'block')
  const undo = useCallback(() => { lastKey.current = ''; setH(p => (p.past.length ? { past: p.past.slice(0, -1), cur: p.past[p.past.length - 1], future: [p.cur, ...p.future] } : p)) }, [])
  const redo = useCallback(() => { lastKey.current = ''; setH(p => (p.future.length ? { past: [...p.past, p.cur], cur: p.future[0], future: p.future.slice(1) } : p)) }, [])
  type PosterType = Look | 'lineup'
  const ptype: PosterType = sp.layout === 'lineup' ? 'lineup' : sp.look
  /** Choosing a type is a template: it also resets the fonts, text color and texture to that type's own. */
  const setType = (t: PosterType) => commit(s => {
    const look: Look = t === 'lineup' ? 'sound' : t
    return { ...s, sp: { ...s.sp, look, layout: t === 'lineup' ? 'lineup' : s.sp.layout === 'lineup' ? 'stack' : s.sp.layout, fonts: defaultFonts(look), texture: 'auto', inkColor: null } }
  }, 'type')
  const setColorway = (v: Colorway) => commit(s => ({ ...s, sp: { ...s.sp, colorway: v, texture: 'auto', inkColor: null, ...accentPatch(accentOf(effectiveColors(s.sp).accent) ?? 'green', v) } }), 'colorway')
  const setAccent = (id: AccentId) => commit(s => ({ ...s, sp: { ...s.sp, ...accentPatch(id, s.sp.colorway) } }), 'accent')
  const eff = effectiveColors(sp), accentNow = accentOf(eff.accent), tex = sp.texture === 'auto' ? autoTexture(sp.look, sp.colorway) : sp.texture
  const notices = useMemo(() => advise({ ...sp, hasPhoto: !!sp.photo }, bgLum).filter(n => !dismissed.includes(n.id)), [sp, bgLum, dismissed])
  useEffect(() => { const live = advise({ ...sp, hasPhoto: !!sp.photo }, bgLum).map(n => n.id); setDismissed(d => (d.every(x => live.includes(x)) ? d : d.filter(x => live.includes(x)))) }, [sp, bgLum])
  const radio = sp.look === 'radio', studio = sp.look === 'studio', hasPhoto = !!sp.photo

  useEffect(() => { if (!loading && (!user || !isDirector)) router.replace(user ? '/host' : '/') }, [loading, user, isDirector, router])
  const loadPubs = useCallback(() => { apiGet<{ posters: Pub[] }>('/api/admin/posters').then(r => setPubs(r.posters)).catch(e => setErr(e instanceof Error ? e.message : 'Could not load posters.')) }, [])
  useEffect(() => { if (user && isDirector) queueMicrotask(loadPubs) }, [user, isDirector, loadPubs])
  useEffect(() => { loadStockPhotos().then(setStock) }, [])

  // Drawing: one render at a time, and the latest spec always wins.
  const specRef = useRef(sp), rendering = useRef(false), again = useRef(false)
  specRef.current = sp
  const draw = useCallback(async () => {
    if (!cv.current) return
    if (rendering.current) { again.current = true; return }
    rendering.current = true
    try {
      do {
        again.current = false; const r = await renderPoster(cv.current, specRef.current); setWarn(r.warnings); setHits({ hits: r.hits, w: r.w, h: r.h })
        setBgLum({ title: lumBehind(cv.current, r.hits.find(x => x.id === 'title')), subtitle: lumBehind(cv.current, r.hits.find(x => x.id === 'subtitle')) })
      } while (again.current)
    } catch { setWarn(['The poster could not be drawn.']) }
    rendering.current = false
  }, [])
  useEffect(() => {
    if (!isDirector) return
    const t = setTimeout(draw, drag.current ? 20 : 120)
    return () => clearTimeout(t)
  }, [sp, isDirector, draw])

  const moveBy = (id: LayerId, ddx: number, ddy: number) => commit(s => {
    const m = s.sp.moves[id] ?? { dx: 0, dy: 0, scale: 1 }
    return { ...s, sp: { ...s.sp, moves: { ...s.sp.moves, [id]: { ...m, dx: m.dx + ddx, dy: m.dy + ddy } } } }
  }, 'nudge' + id)
  const scaleBy = (id: LayerId, f: number) => commit(s => {
    const m = s.sp.moves[id] ?? { dx: 0, dy: 0, scale: 1 }
    return { ...s, sp: { ...s.sp, moves: { ...s.sp.moves, [id]: { ...m, scale: Math.min(2, Math.max(0.3, m.scale * f)) } } } }
  })
  const hideLayer = (id: LayerId) => { if (id === 'footer') return; commit(s => ({ ...s, sp: { ...s.sp, hidden: { ...s.sp.hidden, [id]: true } } })); setSel(null) }
  const showLayer = (id: LayerId) => commit(s => { const hd = { ...s.sp.hidden }; delete hd[id]; return { ...s, sp: { ...s.sp, hidden: hd } } })
  const resetLayer = (id: LayerId) => commit(s => { const mv = { ...s.sp.moves }; delete mv[id]; return { ...s, sp: { ...s.sp, moves: mv } } })

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null
      if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); return }
      const d = e.key === 'ArrowLeft' ? [-1, 0] : e.key === 'ArrowRight' ? [1, 0] : e.key === 'ArrowUp' ? [0, -1] : e.key === 'ArrowDown' ? [0, 1] : null
      if (d && sel) { e.preventDefault(); const st = e.shiftKey ? 0.01 : 0.002; moveBy(sel, d[0] * st, d[1] * st) }
      if ((e.key === 'Delete' || e.key === 'Backspace') && sel) { e.preventDefault(); hideLayer(sel) }
      if (e.key === 'Escape') setSel(null)
    }
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k)
  })

  // Backgrounds
  const bitmapFor = async (b: Background): Promise<ImageBitmap | null> => {
    if (b.kind === 'stock') { const s = stock.find(x => x.id === b.id); return s ? createImageBitmap(await (await fetch(s.src)).blob()) : null }
    return null
  }
  /** Picks a stock photo for the background photo or the content photo (each has its own). */
  const chooseBg = async (b: Background, t: 'bg' | 'card') => {
    try {
      const photo = await bitmapFor(b)
      if (t === 'card') { setCardStock(b.kind === 'stock' ? b.id : ''); commit(s => ({ ...s, sp: { ...s.sp, card: photo, cardTint: s.sp.card ? s.sp.cardTint : 'green', cardStrength: s.sp.card ? s.sp.cardStrength : 0.6 } })); return }
      commit(s => ({ sp: { ...s.sp, photo, ...(photo && s.sp.photo === null ? { tint: s.sp.tint === 'none' ? 'green' : s.sp.tint } : {}) }, bg: photo ? b : { kind: 'none' } }))
    } catch { setErr('That photo could not be loaded.') }
  }
  const onUpload = async (f: File | undefined, key: 'photo' | 'card') => {
    if (!f) return
    try { const bmp = await createImageBitmap(f); commit(s => ({ sp: { ...s.sp, [key]: bmp }, bg: key === 'photo' ? { kind: 'none' } : s.bg })) } catch { setErr('That picture could not be read. Try a JPEG or PNG.') }
  }
  const shuffle = async () => {
    const r = shuffleSpec(sp, { stock: stock.map(s => s.id) })
    try {
      const photo = await bitmapFor(r.background)
      commit(s => ({ sp: { ...s.sp, ...r.patch, photo }, bg: photo ? r.background : { kind: 'none' } })); setSel(null)
    } catch { setErr('Shuffle could not load a background. Try again.') }
  }

  // Dragging and resizing on the poster
  const wrap = useRef<HTMLDivElement>(null)
  // The poster is sized in whole pixels to the room around it, so it keeps its proportions on any screen (a percentage height stretched it on tablets).
  const stage = useRef<HTMLElement>(null)
  const [room, setRoom] = useState({ w: 0, h: 0 })
  useEffect(() => {
    const el = stage.current; if (!el) return
    const measure = () => setRoom({ w: Math.max(0, el.clientWidth - 24), h: Math.max(0, el.clientHeight - 24) })
    measure(); const ro = new ResizeObserver(measure); ro.observe(el); return () => ro.disconnect()
  }, [loading, isDirector])
  const toPoster = (e: React.PointerEvent) => { const r = wrap.current!.getBoundingClientRect(); return { x: (e.clientX - r.left) * hits.w / r.width, y: (e.clientY - r.top) * hits.h / r.height } }
  const selHit = sel ? hits.hits.find(x => x.id === sel) : undefined
  const onDown = (e: React.PointerEvent) => {
    const p = toPoster(e), start = h.cur
    const hit = [...hits.hits].reverse().find(x => p.x >= x.x && p.x <= x.x + x.w && p.y >= x.y && p.y <= x.y + x.h)
    if (!hit) { setSel(null); return }
    const m = sp.moves[hit.id] ?? { dx: 0, dy: 0, scale: 1 }
    setSel(hit.id)
    drag.current = { mode: 'move', id: hit.id, px: p.x, py: p.y, start, box: hit, scale0: m.scale, dx0: m.dx, dy0: m.dy }
    wrap.current?.setPointerCapture(e.pointerId); setDragging(true)
  }
  const onHandleDown = (e: React.PointerEvent) => {
    if (!selHit || !sel) return
    e.stopPropagation()
    const p = toPoster(e), m = sp.moves[sel] ?? { dx: 0, dy: 0, scale: 1 }
    drag.current = { mode: 'size', id: sel, px: p.x, py: p.y, start: h.cur, box: selHit, scale0: m.scale, dx0: m.dx, dy0: m.dy }
    wrap.current?.setPointerCapture(e.pointerId); setDragging(true)
  }
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current; if (!d) return
    const p = toPoster(e)
    if (d.mode === 'move') {
      let dx = d.dx0 + (p.x - d.px) / hits.w, dy = d.dy0 + (p.y - d.py) / hits.h
      let gx: number[] = [], gy: number[] = []
      if (snap) {
        // the left, middle and right of the thing snap to the column lines, and the top, middle and bottom to the row lines
        const bx = d.box.x + (dx - d.dx0) * hits.w, by = d.box.y + (dy - d.dy0) * hits.h
        const ax = snapTo([bx, bx + d.box.w / 2, bx + d.box.w], COLS, hits.w), ay = snapTo([by, by + d.box.h / 2, by + d.box.h], ROWS, hits.h)
        dx += ax.adj / hits.w; dy += ay.adj / hits.h; gx = ax.line === null ? [] : [ax.line]; gy = ay.line === null ? [] : [ay.line]
      }
      setGuides({ x: gx, y: gy })
      live(s => ({ ...s, sp: { ...s.sp, moves: { ...s.sp.moves, [d.id]: { dx, dy, scale: d.scale0 } } } }))
    } else {
      // the right edge snaps to a column line, so sizes line up with the grid
      let right = p.x
      if (snap) { const a = snapTo([right], COLS, hits.w, 0.03); right += a.adj; setGuides({ x: a.line === null ? [] : [a.line], y: [] }) }
      const wNew = Math.max(hits.w * 0.06, d.box.centered ? 2 * (right - d.box.x - d.box.w / 2) : right - d.box.x), scale = Math.min(2, Math.max(0.3, d.scale0 * wNew / d.box.w))
      live(s => ({ ...s, sp: { ...s.sp, moves: { ...s.sp.moves, [d.id]: { dx: d.dx0, dy: d.dy0, scale } } } }))
    }
  }
  const onUp = () => {
    const d = drag.current; drag.current = null; setGuides({ x: [], y: [] }); setDragging(false)
    if (d) setH(p => ({ past: [...p.past.slice(-60), d.start], cur: p.cur, future: [] }))
  }

  /** Why this poster may not leave the maker yet (the logo is on every poster, and print posters carry a QR code). */
  const blockers = useMemo(() => exportBlockers(sp, hits.hits, hits.w, hits.h), [sp, hits])
  const save = (b: Blob, ext: string) => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `${(ev?.title || sp.title || 'poster').replace(/\W+/g, '-')}.${ext}`; a.click() }

  // Every poster is for an event. Choosing one fills the title and the when, time and where boxes; a new one is saved as an event when the poster is published.
  /** The event as typed on the poster itself (title, date, time, place), read back so it never has to be typed twice. */
  const typedEvent = (): PosterEvent | null => {
    const info = (re: RegExp) => sp.block.info.find(x => re.test(x.label))?.value ?? ''
    const date = [info(/when|date|day/i), sp.corners.date, sp.lineup.details.date].find(x => x && x.trim()) ?? ''
    const time = [info(/time/i), sp.corners.time, sp.lineup.details.timePlace].find(x => x && x.trim()) ?? ''
    const when = parseTypedWhen(date, time), title = sp.title.replace(/\s+/g, ' ').trim()
    return when && title ? { id: null, title, startAt: when.startAt, endAt: when.endAt, place: info(/where|place/i).trim() } : null
  }
  const openEvents = () => {
    setEvOpen(true); setEvErr('')
    const t = !ev ? typedEvent() : null
    if (t) setNd({ title: t.title, start: toInput(t.startAt), end: toInput(t.endAt), place: t.place })
    else if (!ev && !nd.title.trim()) setNd(n => ({ ...n, title: sp.title.replace(/\s+/g, ' ').trim() }))
    if (!evList) fetch('/api/events/club').then(r => r.json()).then((r: { events: PosterEvent[] }) => setEvList(r.events)).catch(() => { setEvList([]); setEvErr('Could not load the events.') })
  }
  const applyEvent = (e: PosterEvent) => {
    const c = eventCorners(e)
    commit(s => ({ ...s, sp: { ...s.sp, title: e.title.slice(0, 60), block: { ...s.sp.block, type: 'info', info: eventBoxes(e) }, corners: { ...s.sp.corners, date: c.date, time: c.time }, lineup: { ...s.sp.lineup, details: { ...s.sp.lineup.details, date: c.date, timePlace: `${c.time}${e.place.trim() ? `, ${e.place.trim().slice(0, 40)}` : ''}` } } } }))
    commit(s => ({ ...s, sp: { ...s.sp, qrEvent: eventSlug(e.title) } }))
    setEv(e); setEvOpen(false)
  }
  const makeEvent = () => {
    const e: PosterEvent = { id: null, title: nd.title.trim(), startAt: new Date(nd.start).getTime(), endAt: new Date(nd.end).getTime(), place: nd.place.trim() }
    const problem = eventProblem({ ...e, details: '' })
    if (problem) { setEvErr(problem); return }
    applyEvent(e)
  }
  /** The chosen event, saved first if it is new. */
  async function ensureEvent(): Promise<PosterEvent | null> {
    if (!ev) {
      // nothing chosen: use what is already typed on the poster
      const t = typedEvent()
      if (!t) { setErr('Choose the event this poster is for first.'); openEvents(); return null }
      const r = await api<{ id: string }>('/api/events/club', { title: t.title, startAt: t.startAt, endAt: t.endAt, place: t.place, details: '' })
      const saved = { ...t, id: r.id }; setEv(saved); setEvList(null); return saved
    }
    if (ev.id) return ev
    const r = await api<{ id: string }>('/api/events/club', { title: ev.title, startAt: ev.startAt, endAt: ev.endAt, place: ev.place, details: '' })
    const saved = { ...ev, id: r.id }; setEv(saved); setEvList(null); return saved
  }
  async function publish() {
    if (!cv.current || blockers.length) return
    setBusy(true); setErr(''); setMsg('')
    try {
      const e = await ensureEvent(); if (!e) { setBusy(false); return }
      if (e.endAt <= Date.now()) throw new Error('That event has already ended. Pick an upcoming one.')
      const up = await uploadImage(new File([await canvasJpeg(cv.current, 0.9)], 'poster.jpg', { type: 'image/jpeg' }), 'slot')
      const size = sizeOf(sp.format)
      const r = await api<{ posters: Pub[] }>('/api/admin/posters', { action: 'publish', title: e.title, ar: size.h / size.w, imageUrl: up.url, imagePath: up.path, expiresAt: e.endAt })
      setPubs(r.posters); setMsg('Published. It shows on the top left shelf of the home page until the event ends.')
    } catch (e) { setErr(e instanceof Error ? e.message : 'Could not publish.') }
    setBusy(false)
  }
  const act = async (action: string, id: string) => {
    setErr(''); setMsg('')
    try { setPubs((await api<{ posters: Pub[] }>('/api/admin/posters', { action, id })).posters) } catch (e) { setErr(e instanceof Error ? e.message : 'Could not change that.') }
  }

  // Publish to Instagram: preview and confirm first. Nothing is uploaded or sent until the account is connected.
  const igKind = sp.format === 'story' ? 'story' : sp.format === 'post' ? 'post' : null
  async function openInstagram() {
    if (!cv.current || blockers.length) return
    const te = ev ?? typedEvent()
    if (!te) { setErr('Choose the event this poster is for first.'); openEvents(); return }
    const day = new Date(te.startAt).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }), clock = new Date(te.startAt).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
    setIg({ open: true, ready: null, caption: ig.caption || `${te.title}\n${day}, ${clock}${te.place ? `, ${te.place}` : ''}\nbabsonradio.com/events`, busy: false, note: '', preview: cv.current.toDataURL('image/jpeg', 0.7) })
    try { const r = await apiGet<{ ready: boolean }>('/api/admin/instagram-post'); setIg(x => ({ ...x, ready: r.ready })) } catch { setIg(x => ({ ...x, ready: false, note: 'Could not check the Instagram connection.' })) }
  }
  async function sendInstagram() {
    if (!cv.current || !igKind || blockers.length) return
    setIg(x => ({ ...x, busy: true, note: '' }))
    try {
      if (!(await ensureEvent())) { setIg(x => ({ ...x, busy: false })); return }
      const up = await uploadImage(new File([await canvasJpeg(cv.current, 0.92)], 'poster.jpg', { type: 'image/jpeg' }), 'slot')
      const r = await api<{ ok: boolean; reason?: string }>('/api/admin/instagram-post', { kind: igKind, imageUrl: up.url, imagePath: up.path, caption: ig.caption })
      setIg(x => ({ ...x, busy: false, note: r.ok ? 'Sent to Instagram.' : 'Instagram is not connected yet, so nothing was posted.' }))
    } catch (e) { setIg(x => ({ ...x, busy: false, note: e instanceof Error ? e.message : 'Could not post.' })) }
  }

  const suggestions: Suggestion[] = useMemo(() => suggest({
    look: sp.look, colorway: sp.colorway, format: sp.format, layout: sp.layout, hasPhoto: !!sp.photo, tint: sp.tint, inkColor: sp.inkColor, accentColor: sp.accentColor,
    title: sp.title, body: sp.body, blockType: sp.block.type, infoLabels: sp.block.info.map(x => x.label), cornersFilled: !!(sp.corners.date || sp.corners.time), hasEvent: !!ev, bgLum,
  }), [sp, ev, bgLum])
  async function openAll() {
    setAll({ open: true, imgs: [] })
    while (rendering.current) await new Promise(r => setTimeout(r, 40))
    rendering.current = true
    try {
      const imgs: { f: Format; url: string }[] = []
      for (const [f] of FORMAT_NAMES) {
        const c = document.createElement('canvas'); await renderPoster(c, { ...specRef.current, format: f })
        const t = document.createElement('canvas'), k = 520 / Math.max(c.width, c.height); t.width = Math.round(c.width * k); t.height = Math.round(c.height * k)
        t.getContext('2d')!.drawImage(c, 0, 0, t.width, t.height); imgs.push({ f, url: t.toDataURL('image/jpeg', 0.8) })
      }
      setAll({ open: true, imgs })
    } catch { setErr('Could not draw the other sizes.') }
    rendering.current = false; again.current = true; draw()
  }
  if (loading || !isDirector) return null
  const b = sp.block, m = sel ? sp.moves[sel] : undefined
  const size = sizeOf(sp.format)

  // ------------------------------------------------------------ left: design
  /** Tint, strength, brightness and contrast for the background photo or the framed photo. */
  const photoLook = (k: 'bg' | 'card') => {
    const f = k === 'bg' ? { tint: 'tint', strength: 'strength', bri: 'brightness', con: 'contrast' } as const : { tint: 'cardTint', strength: 'cardStrength', bri: 'cardBrightness', con: 'cardContrast' } as const
    const bri = sp[f.bri] as number, con = sp[f.con] as number
    const vk = k === 'bg' ? 'photoView' : 'cardView', view = sp[vk] ?? NO_VIEW, setView = (v: typeof NO_VIEW) => set(vk, v)
    return (
      <div className="space-y-2">
        <label className="block text-sm">Tint strength<input type="range" className="w-full" min={0} max={1} step={0.05} value={sp[f.strength] as number} onChange={e => set(f.strength, Number(e.target.value))} /></label>
        <label className="block text-sm">Brightness<input type="range" className="w-full" min={-0.5} max={0.5} step={0.05} value={bri} onChange={e => set(f.bri, Number(e.target.value))} /></label>
        <label className="block text-sm">Contrast<input type="range" className="w-full" min={-0.5} max={0.5} step={0.05} value={con} onChange={e => set(f.con, Number(e.target.value))} /></label>
        <div className="space-y-2 pt-1"><p className="text-xs opacity-70">Crop and position</p>
          <label className="block text-sm">Zoom<input type="range" className="w-full" min={1} max={3} step={0.05} value={view.zoom} onChange={e => setView({ ...view, zoom: Number(e.target.value) })} /></label>
          <label className="block text-sm">Left to right<input type="range" className="w-full" min={-1} max={1} step={0.05} value={view.x} onChange={e => setView({ ...view, x: Number(e.target.value) })} /></label>
          <label className="block text-sm">Up and down<input type="range" className="w-full" min={-1} max={1} step={0.05} value={view.y} onChange={e => setView({ ...view, y: Number(e.target.value) })} /></label>
          {(view.zoom !== 1 || view.x !== 0 || view.y !== 0) && <button type="button" className={btn} onClick={() => setView(NO_VIEW)}>Reset crop</button>}
        </div>
        {(bri !== 0 || con !== 0) && <button type="button" className={btn} onClick={() => commit(s => ({ ...s, sp: { ...s.sp, [f.bri]: 0, [f.con]: 0 } }))}>Reset brightness and contrast</button>}
      </div>
    )
  }
  const essentials = (
    <>
      <Group title="Type"><Pick<PosterType> v={ptype} set={setType} opts={[['sound', 'Sound'], ['radio', 'Radio'], ['studio', 'Studio'], ['lineup', 'Lineup']]} /></Group>
      <Group title="Colors"><Pick<Colorway> v={sp.colorway} set={setColorway} opts={[['dark', 'Dark'], ['white', 'White'], ['mono', 'Black and white']]} /></Group>
      {sp.layout !== 'lineup' && <Group title="Layout"><Pick<Layout> v={sp.layout} set={v => set('layout', v)} opts={[['stack', 'Stack'], ['centered', 'Centered'], ['bottom', 'Title low'], ['corners', 'Corners']]} /></Group>}
    </>
  )
  const textures = TEXTURES
  const stockGrid = (t: 'bg' | 'card') => {
    const cur = t === 'bg' ? (bg.kind === 'stock' ? bg.id : '') : cardStock
    return stock.length === 0 ? <p className="text-sm opacity-80">No stock photos yet. Add them in public/poster-kit/stock.</p> : (
      <div className="grid grid-cols-4 gap-1.5">
        {stock.map(x => (
          // eslint-disable-next-line @next/next/no-img-element
          <button key={x.id} type="button" onClick={() => chooseBg({ kind: 'stock', id: x.id }, t)} aria-pressed={cur === x.id} aria-label={`${t === 'bg' ? 'Background' : 'Content'}: ${x.label}`} title={x.label} className="pp block rounded-lg overflow-hidden aspect-[4/5]" style={{ outline: cur === x.id ? `3px solid ${DK}` : '1px solid #12121133', outlineOffset: 1 }}><img src={x.src} alt="" className="w-full h-full object-cover" /></button>
        ))}
      </div>
    )
  }
  const photos = (
    <>
      <Group title="Background photo">
        {stockGrid('bg')}
        <label className="block text-sm pt-1">Your own photo<input type="file" accept="image/*" className="text-sm w-full" onChange={e => onUpload(e.target.files?.[0], 'photo')} /></label>
        {hasPhoto ? <>
          {photoLook('bg')}
          <button type="button" className={btn} onClick={() => commit(s => ({ sp: { ...s.sp, photo: null }, bg: { kind: 'none' } }))}>Remove the background photo</button>
        </> : <p className="text-sm opacity-80">None. The poster uses the texture below.</p>}
      </Group>
      <Group title="Content photo">
        {stockGrid('card')}
        <label className="block text-sm pt-1">Your own photo<input type="file" accept="image/*" className="text-sm w-full" onChange={e => onUpload(e.target.files?.[0], 'card')} /></label>
        {sp.card ? <>
          <p className="text-xs opacity-70">Drag it on the poster to place it. Drag the dot on its corner to resize.</p>
          <Pick<CardFrame> v={sp.cardFrame} set={v => set('cardFrame', v)} opts={FRAMES} />
          {photoLook('card')}
          <button type="button" className={btn} onClick={() => { setCardStock(''); set('card', null) }}>Remove the content photo</button>
        </> : <p className="text-sm opacity-80">None. Use one, the other, or both.</p>}
        {sp.card && sp.layout === 'corners' && <p className="text-sm font-semibold">The Corners layout has no room for it. <button type="button" className="pp underline" onClick={() => set('layout', 'stack')}>Switch to Stack</button></p>}
        {sp.card && sp.hidden.card && <button type="button" className={btn} onClick={() => showLayer('card')}>Show it again</button>}
      </Group>
    </>
  )
  const roughness = (
    <Group title="Rough look: less refined, like a screenshot or photocopy">
      <Pick v={Object.entries(EFFECT_PRESETS).find(([, v]) => v === sp.effects)?.[0] ?? 'custom'} set={k => k !== 'custom' && set('effects', EFFECT_PRESETS[k])} opts={[['none', 'Clean'], ['rough', 'Rough'], ['photocopy', 'Photocopy'], ['screenshot', 'Screenshot']]} />
      {(['blur', 'compress', 'noise'] as const).map(k => <Slider key={k} label={k === 'blur' ? 'Blur' : k === 'compress' ? 'Compression' : 'Noise'} v={sp.effects[k]} set={v => set('effects', { ...sp.effects, [k]: v })} />)}
    </Group>
  )
  const itemIds = (Object.keys(LAYER_NAMES) as LayerId[]).filter(id => hits.hits.some(x => x.id === id) || sp.hidden[id])
  const extras = (
    <>
      <Group title="Items on the poster (click the eye to hide one)">
        <ul className="space-y-1">
          {itemIds.map(id => (
            <li key={id} className="flex items-center gap-2 min-h-8 text-sm">
              <button type="button" disabled={id === 'footer'} title={id === 'footer' ? 'The logo is on every poster' : undefined} aria-pressed={!sp.hidden[id]} aria-label={`${sp.hidden[id] ? 'Show' : 'Hide'} ${LAYER_NAMES[id]}`} onClick={() => (sp.hidden[id] ? showLayer(id) : hideLayer(id))} className={`pp w-9 min-h-8 rounded-[8px] border border-[#12121155] ${sp.hidden[id] ? 'bg-white opacity-60' : 'bg-[#173d1c] text-[#f7f4ed]'}`}>
                <svg className="mx-auto" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={sp.hidden[id] ? 'M3 3l18 18M10.6 6.2A9.6 9.6 0 0112 6c5 0 8.5 4 9.5 6a14 14 0 01-2.7 3.4M6.4 7.5C4.4 9 3 11 2.5 12c1 2 4.5 6 9.5 6 1.3 0 2.5-.3 3.6-.8M9.9 9.9a3 3 0 004.2 4.2' : 'M2.5 12C3.5 10 7 6 12 6s8.5 4 9.5 6c-1 2-4.5 6-9.5 6s-8.5-4-9.5-6zM12 9a3 3 0 100 6 3 3 0 000-6z'} /></svg>
              </button>
              <button type="button" className={`pp flex-1 text-left ${sp.hidden[id] ? 'opacity-60 line-through' : ''}`} onClick={() => !sp.hidden[id] && setSel(id)}>{LAYER_NAMES[id]}</button>
            </li>
          ))}
        </ul>
        {itemIds.some(id => sp.hidden[id]) && <button type="button" className={btn} onClick={() => commit(s => ({ ...s, sp: { ...s.sp, hidden: {} } }))}>Bring everything back</button>}
      </Group>
      <Group title="Stickers and bits">
        <Check on={sp.tilt} set={v => set('tilt', v)}>Tilt cards, bands and stickers a little</Check>
        {(radio || studio) && <Check on={sp.beaver} set={v => set('beaver', v)}>Beaver sticker over the title</Check>}
        {radio && <Check on={sp.eq} set={v => set('eq', v)}>Level meter along the bottom</Check>}
      </Group>
      {sp.format === 'print' && (
        <Group title="QR code (print only)">
          <label className="block text-sm">Where it goes (blank: the standard babsonradio.com/qr1 code)<input className={field} maxLength={200} placeholder="https://babsonradio.com/..." value={sp.qrUrl} onChange={e => set('qrUrl', e.target.value)} /></label>
          <label className="block text-sm">Words beside it<input className={field} maxLength={40} placeholder="Scan to listen" value={sp.qrLabel} onChange={e => set('qrLabel', e.target.value)} /></label>
          <QrTargets event={sp.qrEvent ?? ''} />
        </Group>
      )}
      {studio && sp.layout !== 'corners' && (
        <Group title="On Air sticker (Studio)">
          <Check on={sp.lcd.on} set={v => set('lcd', { ...sp.lcd, on: v })}>Show it</Check>
          {sp.lcd.on && <div className="grid grid-cols-2 gap-2">
            <label className="text-sm">Word<input className={field} maxLength={14} value={sp.lcd.big} onChange={e => set('lcd', { ...sp.lcd, big: e.target.value })} /></label>
            <label className="text-sm">Small line<input className={field} maxLength={30} value={sp.lcd.topRight} onChange={e => set('lcd', { ...sp.lcd, topRight: e.target.value })} /></label>
            <Check on={sp.lcd.bigLive} set={v => set('lcd', { ...sp.lcd, bigLive: v })}>Live red</Check>
          </div>}
        </Group>
      )}
    </>
  )

  // ------------------------------------------------------------ right: words (small, so it never needs to scroll)
  const arr = <T,>(a: T[], i: number, v: Partial<T>) => a.map((x, j) => (j === i ? { ...x, ...v } : x))
  const X = ({ onClick, label }: { onClick: () => void; label: string }) => <button type="button" aria-label={label} title={label} onClick={onClick} className="pp w-9 min-h-9 rounded-[8px] border border-[#12121155] bg-white text-base leading-none">×</button>
  const row3 = 'grid grid-cols-[1fr_2fr_auto] gap-1.5'
  const addBox: { label: string; run: () => void } | null =
    b.type === 'info' && b.info.length < MAX_INFO ? { label: 'Add a box', run: () => setBlock({ info: [...b.info, { label: '', value: '' }] }) }
    : b.type === 'list' && b.list.length < 6 ? { label: 'Add a card', run: () => setBlock({ list: [...b.list, ''] }) }
    : b.type === 'steps' && b.steps.length < 4 ? { label: 'Add a step', run: () => setBlock({ steps: [...b.steps, { title: '', text: '' }] }) }
    : b.type === 'roles' && b.roles.length < 4 ? { label: 'Add a role', run: () => setBlock({ roles: [...b.roles, { name: '', text: '' }] }) } : null
  const colorsPane = (
    <div className="space-y-3">
      <div className="space-y-1.5"><p className="text-xs opacity-70">Title color (all the text): white or black</p><Colors label="Title color" value={parseInt(eff.ink.slice(1, 3), 16) > 128 ? '#ffffff' : '#121211'} set={v => set('inkColor', v)} only={['#ffffff', '#121211']} /></div>
      <div className="space-y-1.5"><p className="text-xs opacity-70">Accent color (shadows, bands, labels and photo tints)</p>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Accent color">{[...ACCENTS, ...EXTRA_ACCENTS].map(a => (
          <button key={a.id} type="button" aria-pressed={accentNow === a.id} onClick={() => setAccent(a.id)} className={`pp inline-flex items-center gap-1.5 px-2.5 min-h-8 rounded-[8px] border text-sm ${accentNow === a.id ? 'bg-[#173d1c] text-[#f7f4ed] border-[#173d1c]' : 'bg-white text-[#121211] border-[#12121166]'}`}>
            <span className="w-3.5 h-3.5 rounded-full" style={{ background: accentHex(a.id, sp.colorway), border: '1px solid #12121166' }} />{a.name}</button>
        ))}</div></div>
      <Group title="Background texture (a photo replaces it)">
        <div className="grid grid-cols-4 gap-2">
          {textures.map(([k, l]) => (
            <button key={k} type="button" title={l} aria-label={l} onClick={() => commit(s => ({ sp: { ...s.sp, texture: k, photo: null }, bg: { kind: 'none' } }))} aria-pressed={tex === k && !hasPhoto} className="pp block aspect-square rounded-lg"
              style={{ background: TEXTURE_FILES[k] ? `center / cover url(/poster-kit/${TEXTURE_FILES[k]})` : k === 'paper' ? '#fff' : '#ddd', outline: tex === k && !hasPhoto ? `3px solid ${DK}` : '1px solid #12121133', outlineOffset: 1 }} />
          ))}
        </div>
      </Group>
    </div>
  )
  const words = (
    <div className="space-y-1.5">
      {(['title', 'subtitle', 'text'] as const).map(k => (
        <div key={k} className="space-y-1.5"><p className="text-xs opacity-70">{k === 'title' ? 'Title font' : k === 'subtitle' ? 'Subtitle font' : 'Other text font'}</p>
          <Pick<PosterFont> v={sp.fonts[k]} set={v => set('fonts', { ...sp.fonts, [k]: v })} opts={[['barlow', 'Barlow'], ['brush-up', 'Brush Up']]} /></div>
      ))}
      <label className="block text-xs opacity-80">Small line above the title<input className={field} maxLength={60} value={sp.kicker} onChange={e => set('kicker', e.target.value)} /></label>
      <label className="block text-xs opacity-80">Title (four words or fewer)<textarea className={field + ' py-1'} rows={2} maxLength={60} value={sp.title} onChange={e => set('title', e.target.value)} /></label>
      <label className="block text-xs opacity-80">What it is<input className={field} maxLength={80} value={sp.subtitle} onChange={e => set('subtitle', e.target.value)} /></label>
      {sp.layout !== 'corners' && sp.layout !== 'lineup' && <label className="block text-xs opacity-80">More words (160 characters)<input className={field} maxLength={160} value={sp.body} onChange={e => set('body', e.target.value)} /></label>}
      {sp.layout === 'lineup' ? (
        <div className="space-y-2">
          <div className="space-y-1.5"><p className="text-xs opacity-70">Lineup style</p><Pick v={sp.lineup.style} set={v => set('lineup', { ...sp.lineup, style: v })} opts={LINEUP_STYLES} /></div>
          <div className="space-y-1.5"><p className="text-xs opacity-70">Background (the photo strip uses your photo)</p><Pick<LineupTint> v={sp.lineup.tint} set={v => set('lineup', { ...sp.lineup, tint: v })} opts={[['mono', 'Mono'], ['green', 'Green'], ['red', 'Red']]} /></div>
          <label className="block text-xs opacity-80">Headliners, one per line (up to {MAX_HEADLINERS})<textarea className={field + ' py-1'} rows={4} value={sp.lineup.headliners.join('\n')} onChange={e => set('lineup', { ...sp.lineup, headliners: e.target.value.split('\n') })} /></label>
          <label className="block text-xs opacity-80">Headliner time<input className={field} maxLength={20} value={sp.lineup.headlinerTime} onChange={e => set('lineup', { ...sp.lineup, headlinerTime: e.target.value })} /></label>
          <label className="block text-xs opacity-80">Opening acts line<input className={field} maxLength={50} value={sp.lineup.openersLabel} onChange={e => set('lineup', { ...sp.lineup, openersLabel: e.target.value })} /></label>
          <label className="block text-xs opacity-80">Opening acts, one per line (up to {MAX_OPENERS})<textarea className={field + ' py-1'} rows={3} value={sp.lineup.openers.join('\n')} onChange={e => set('lineup', { ...sp.lineup, openers: e.target.value.split('\n') })} /></label>
          {([['date', 'Date (one line)'], ['timePlace', 'Time and place (one line)'], ['url', 'Web address']] as const).map(([k, l]) => (
            <label key={k} className="block text-xs opacity-80">{l}<input className={field} maxLength={60} value={sp.lineup.details[k]} onChange={e => set('lineup', { ...sp.lineup, details: { ...sp.lineup.details, [k]: e.target.value } })} /></label>
          ))}
          <div className="flex flex-wrap gap-2"><button type="button" className={btn} onClick={() => set('lineup', { ...sp.lineup, tearSeed: newSeed() })}>Randomize tear</button><button type="button" className={btn} onClick={() => set('lineup', { ...sp.lineup, seed: newSeed() })}>Shuffle the names</button></div>
        </div>
      ) : sp.layout === 'corners' ? (
        <div className="grid grid-cols-2 gap-2">
          {([['date', 'Date (top right)'], ['time', 'Time (top right)'], ['bottomLeft', 'Bottom left'], ['bottomRight', 'Bottom right']] as const).map(([k, l]) => (
            <label key={k} className="text-xs opacity-80">{l}<input className={field} maxLength={40} value={sp.corners[k]} onChange={e => set('corners', { ...sp.corners, [k]: e.target.value })} /></label>
          ))}
        </div>
      ) : (
        <>
          <div className="space-y-1.5"><div className="flex items-center justify-between"><p className="text-xs opacity-70">Content format</p>{addBox && <button type="button" className="pp text-xs underline min-h-6" onClick={addBox.run}>{addBox.label}</button>}</div><select aria-label="Content format" className={field} value={b.type} onChange={e => setBlock({ type: e.target.value as BlockType })}>{([['info', 'Event details'], ['list', 'Generic details'], ['steps', 'Numbered steps'], ['roles', 'Roles'], ['none', 'None']] as [BlockType, string][]).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
          <div className="space-y-1.5">
            {b.type === 'info' && <>
              {b.info.map((x, i) => (
                <div key={i} className={row3}>
                  <input aria-label={`Box ${i + 1} title`} className={field} placeholder="When" maxLength={16} value={x.label} onChange={e => setBlock({ info: arr(b.info, i, { label: e.target.value }) })} />
                  <input aria-label={`Box ${i + 1} text`} className={field} placeholder="Thu, Dec 11" maxLength={40} value={x.value} onChange={e => setBlock({ info: arr(b.info, i, { value: e.target.value }) })} />
                  <X label="Remove this box" onClick={() => setBlock({ info: b.info.filter((_, j) => j !== i) })} />
                </div>
              ))}
            </>}
            {b.type === 'list' && <>
              {b.list.map((x, i) => (
                <div key={i} className="grid grid-cols-[1fr_auto] gap-1.5">
                  <input aria-label={`Card ${i + 1}`} className={field} maxLength={40} value={x} onChange={e => setBlock({ list: b.list.map((y, j) => (j === i ? e.target.value : y)) })} />
                  <X label="Remove this card" onClick={() => setBlock({ list: b.list.filter((_, j) => j !== i) })} />
                </div>
              ))}
            </>}
            {b.type === 'steps' && <>
              {b.steps.map((x, i) => (
                <div key={i} className={row3}>
                  <input aria-label={`Step ${i + 1} title`} className={field} placeholder="Get trained" maxLength={20} value={x.title} onChange={e => setBlock({ steps: arr(b.steps, i, { title: e.target.value }) })} />
                  <input aria-label={`Step ${i + 1} text`} className={field} placeholder="Short line (optional)" maxLength={60} value={x.text} onChange={e => setBlock({ steps: arr(b.steps, i, { text: e.target.value }) })} />
                  <X label="Remove this step" onClick={() => setBlock({ steps: b.steps.filter((_, j) => j !== i) })} />
                </div>
              ))}
            </>}
            {b.type === 'roles' && <>
              {b.roles.map((x, i) => (
                <div key={i} className={row3}>
                  <input aria-label={`Role ${i + 1} name`} className={field} placeholder="Host" maxLength={20} value={x.name} onChange={e => setBlock({ roles: arr(b.roles, i, { name: e.target.value }) })} />
                  <input aria-label={`Role ${i + 1} text`} className={field} placeholder="What they do" maxLength={60} value={x.text} onChange={e => setBlock({ roles: arr(b.roles, i, { text: e.target.value }) })} />
                  <X label="Remove this role" onClick={() => setBlock({ roles: b.roles.filter((_, j) => j !== i) })} />
                </div>
              ))}
            </>}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <label className="text-xs opacity-80">Button line<input className={field} maxLength={30} value={sp.cta.text} onChange={e => set('cta', { ...sp.cta, text: e.target.value })} /></label>
            <label className="text-xs opacity-80">Under the button<input className={field} maxLength={40} value={sp.cta.sub} onChange={e => set('cta', { ...sp.cta, sub: e.target.value })} /></label>
          </div>
        </>
      )}
      <Check on={sp.trainingLine} set={v => set('trainingLine', v)}>Add the training line (for studio trainings)</Check>
    </div>
  )

  const sizePicker = <Pick<Format> v={sp.format} set={v => set('format', v)} opts={FORMAT_NAMES} />
  const extrasAll = (
    <>
      {extras}
      <Group title="Tools">
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={openAll} className={btn}>View all sizes</button>
          <button type="button" onClick={() => setPubOpen(true)} className={btn}>Published ({pubs.length})</button>
        </div>
        <Check on={snap} set={setSnap}>Snap to grid</Check>
        <div className="pt-2"><button type="button" onClick={shuffle} className={btn}>Shuffle everything</button><p className="text-xs opacity-70 pt-1">Picks a random look. Undo brings yours back.</p></div>
      </Group>
    </>
  )
  const vibe = (
    <>
      {essentials}
      <Group title="Size">{sizePicker}</Group>
      {roughness}
    </>
  )
  const finish = (
    <div className="flex flex-wrap items-end gap-2">
      {blockers.length > 0 && <p role="alert" className="basis-full text-sm text-[#a01818]">{blockers.join(' ')}</p>}
      <button type="button" onClick={openEvents} className={btn + ' max-w-[18rem] truncate'}>{ev ? `Event: ${ev.title}${ev.id ? '' : ' (new)'}` : 'Choose the event'}</button>
      <button type="button" disabled={blockers.length > 0} onClick={async () => cv.current && !blockers.length && save(await canvasPng(cv.current), 'png')} className={btn}>Download picture</button>
      {sp.format === 'print' && <button type="button" disabled={blockers.length > 0} onClick={async () => cv.current && !blockers.length && save(await pdfFromCanvas(cv.current), 'pdf')} className={btn}>Download PDF</button>}
      <button type="button" disabled={busy || blockers.length > 0} onClick={publish} className={btn}>{busy ? 'Publishing…' : 'Publish to home page'}</button>
      {isDir && <button type="button" disabled={blockers.length > 0} onClick={openInstagram} className={btnPrimary}>Publish to Instagram</button>}
    </div>
  )

  // The five tabs follow the order a poster gets made: the overall vibe, then colors, then the words, then photos, then extras. Anyone can jump to any of them.
  const steps: [Step, string, ReactNode, ReactNode][] = [
    ['vibe', 'Vibe', <Icon key="v" d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0M14 4v4M8 10v4M16 16v4" />, vibe],
    ['colors', 'Colors', <Icon key="c" d="M12 3a9 9 0 100 18c1.5 0 2-1 1.4-2-.7-1.2 0-2.5 1.6-2.5H17a4 4 0 004-4c0-5-4-9.5-9-9.5zM7.5 11h.01M10 7.5h.01M14.5 7.5h.01" />, colorsPane],
    ['text', 'Text', <Icon key="t" d="M5 6V4h14v2M12 4v16M9 20h6" />, words],
    ['photos', 'Photos', <Icon key="p" d="M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15 9.5h.01" />, photos],
    ['extras', 'Extras', <Icon key="x" d="M12 3l2 5 5 2-5 2-2 5-2-5-5-2 5-2zM19 15l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z" />, extrasAll],
  ]
  const si = steps.findIndex(x => x[0] === step), stepBody = steps[si][3]
  const nextBack = (
    <div className="flex gap-2 pt-2 pb-1">
      {si > 0 && <button type="button" className={btn} onClick={() => setStep(steps[si - 1][0])}>Back: {steps[si - 1][1]}</button>}
      <span className="flex-1" />
      {si < steps.length - 1 ? <button type="button" className={btnPrimary} onClick={() => setStep(steps[si + 1][0])}>Next: {steps[si + 1][1]}</button> : <button type="button" className={btnPrimary} onClick={() => setShareOpen(true)}>Finish and share</button>}
    </div>
  )
  const tabBtn = (k: Step, l: string, ic: ReactNode, rail: boolean) => (
    <button key={k} type="button" role="tab" aria-selected={step === k} onClick={() => { if (!rail && step === k) setSheet(o => !o); else { setStep(k); setSheet(true) } }}
      className={`pp flex flex-col items-center justify-center gap-0.5 rounded-[10px] text-[11px] leading-tight ${rail ? 'min-h-14 w-full' : 'min-h-12 flex-1'} ${step === k ? 'bg-[#173d1c] text-[#f7f4ed]' : ''}`}>{ic}{l}</button>
  )

  return (
    <div className="fixed inset-0 z-40 flex flex-col" style={{ background: PAPER, color: INK }}>
      {notices.length > 0 && (
        <div className="fixed z-50 bottom-24 md:bottom-4 left-1/2 -translate-x-1/2 w-[min(28rem,calc(100vw-1.5rem))] space-y-2" role="region" aria-label="Brand guideline notices">
          {notices.map(n => (
            <div key={n.id} role="status" className="rounded-[10px] bg-white border border-[#12121155] shadow-lg p-3 flex gap-3 items-start text-sm">
              <div className="flex-1 space-y-1.5">
                <p>{n.text}</p>
                {n.fix && <button type="button" className={btn} onClick={() => { const fx = n.fix!.apply; commit(s => ({ ...s, sp: { ...s.sp, ...fx } })) }}>{n.fix.label}</button>}
              </div>
              <button type="button" aria-label="Dismiss" title="Dismiss" className="pp w-9 min-h-9 rounded-[8px] text-lg leading-none" onClick={() => setDismissed(d => [...d, n.id])}>×</button>
            </div>
          ))}
        </div>
      )}
      {/* top bar */}
      <div className="flex items-center gap-2 px-2 md:px-4 h-14 shrink-0 bg-white border-b border-[#12121122] relative z-30">
        <button type="button" onClick={() => router.push(isDir ? '/eboard' : '/arts')} className={btn} aria-label="Back to home">‹<span className="hidden md:inline">&nbsp;Back</span></button>
        <h1 className="text-xl font-light mx-1 hidden lg:block whitespace-nowrap">Poster maker</h1>
        <button type="button" onClick={undo} disabled={!h.past.length} aria-label="Undo" className={btn}>↶<span className="hidden md:inline">&nbsp;Undo</span></button>
        <button type="button" onClick={redo} disabled={!h.future.length} aria-label="Redo" className={btn}>↷<span className="hidden md:inline">&nbsp;Redo</span></button>
        <button type="button" onClick={shuffle} className="pp hidden lg:inline-flex items-center justify-center min-h-10 px-3 md:px-5 rounded-[10px] text-base font-semibold text-white whitespace-nowrap" style={{ background: GREEN }}>Shuffle<span className="hidden md:inline">&nbsp;everything</span></button>
        <button type="button" onClick={openEvents} className={btn + ' max-w-[16rem] truncate hidden lg:inline-flex'} title={ev ? ev.title : 'Choose the event'}>{ev ? `Event: ${ev.title}` : 'Choose the event'}</button>
        <div className="relative">
          <button type="button" onClick={() => setSugOpen(o => !o)} aria-expanded={sugOpen} className={btn}>Tips<span className="hidden lg:inline">&nbsp;and suggestions</span> ({suggestions.length})</button>
          {sugOpen && (
            <div className="absolute left-0 top-full mt-1 z-50 w-80 max-w-[90vw] bg-white border border-[#12121144] rounded-xl shadow-lg p-3 space-y-2">
              {suggestions.length === 0 && <p className="text-sm">Nothing to suggest. Looks good.</p>}
              {suggestions.map(x => (
                <div key={x.id} className="text-sm space-y-1.5 pb-2 border-b border-[#12121122] last:border-0 last:pb-0">
                  <p>{x.text}</p>
                  {x.apply && <button type="button" className={btn} onClick={() => { commit(s => ({ ...s, sp: { ...s.sp, ...x.apply } })); setSugOpen(false) }}>Do it</button>}
                </div>
              ))}
            </div>
          )}
        </div>
        <span className="flex-1" />
        {(err || msg) && <span role={err ? 'alert' : 'status'} className="text-sm max-w-[10rem] sm:max-w-xs truncate" title={err || msg}>{err || msg}</span>}
        <button type="button" onClick={() => setShareOpen(true)} className={btnPrimary}>Share</button>
      </div>

      <div className="flex-1 min-h-0 flex flex-col md:grid md:grid-cols-[72px_300px_minmax(0,1fr)] md:grid-rows-[minmax(0,1fr)]">
        <main ref={stage} className="md:col-start-3 md:row-start-1 relative flex-1 min-h-0 flex items-center justify-center p-3">
          <div ref={wrap} className="relative touch-none select-none" style={(() => { const k = Math.min(room.w / size.w, room.h / size.h); return k > 0 ? { width: Math.floor(size.w * k), height: Math.floor(size.h * k) } : { aspectRatio: `${size.w} / ${size.h}`, height: '100%', maxWidth: '100%' } })()}
            onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
            <canvas ref={cv} className="w-full h-full block bg-black/20 shadow-lg" aria-label="Poster preview" />
            {selHit && (
              <div className="absolute pointer-events-none" style={{ left: `${selHit.x / hits.w * 100}%`, top: `${selHit.y / hits.h * 100}%`, width: `${selHit.w / hits.w * 100}%`, height: `${selHit.h / hits.h * 100}%`, border: `2px solid ${GREEN}`, outline: '1px solid #fff' }}>
                <span role="button" aria-label="Resize" onPointerDown={onHandleDown} className="pointer-events-auto absolute -right-3 -bottom-3 w-6 h-6 rounded-full bg-white cursor-nwse-resize" style={{ border: `3px solid ${GREEN}` }} />
              </div>
            )}
            {snap && dragging && <>
              {Array.from({ length: COLS + 1 }, (_, k) => <div key={`c${k}`} className="absolute top-0 bottom-0 w-px pointer-events-none" style={{ left: `${k / COLS * 100}%`, background: '#ffffff55' }} />)}
              {Array.from({ length: ROWS + 1 }, (_, k) => <div key={`r${k}`} className="absolute left-0 right-0 h-px pointer-events-none" style={{ top: `${k / ROWS * 100}%`, background: '#ffffff55' }} />)}
            </>}
            {guides.x.map(x => <div key={`gx${x}`} className="absolute top-0 bottom-0 w-px pointer-events-none" style={{ left: `${x / hits.w * 100}%`, background: GREEN, boxShadow: '0 0 0 1px #fff8' }} />)}
            {guides.y.map(y => <div key={`gy${y}`} className="absolute left-0 right-0 h-px pointer-events-none" style={{ top: `${y / hits.h * 100}%`, background: GREEN, boxShadow: '0 0 0 1px #fff8' }} />)}
          </div>
          {sel && (
            <div className="absolute top-3 left-1/2 -translate-x-1/2 flex items-center gap-2 bg-white border border-[#12121133] rounded-xl px-3 py-2 shadow">
              <b className="text-sm font-semibold">{LAYER_NAMES[sel]}</b>
              <button type="button" className={btn} onClick={() => scaleBy(sel, 1 / 1.1)}>Smaller</button>
              <button type="button" className={btn} onClick={() => scaleBy(sel, 1.1)}>Larger</button>
              <button type="button" className={btn} disabled={!m} onClick={() => resetLayer(sel)}>Reset</button>
              <button type="button" className={btn} onClick={() => hideLayer(sel)}>Delete</button>
              <button type="button" className={btn} onClick={() => setSel(null)}>Done</button>
            </div>
          )}
          {!sel && warn.length > 0 && <p role="status" className="absolute bottom-3 left-3 right-3 text-center text-xs bg-white/90 rounded-lg px-3 py-1.5">{warn[0]}</p>}
        </main>
        <nav className="hidden md:flex md:col-start-1 md:row-start-1 flex-col gap-2 p-2 bg-white border-r border-[#12121122]" role="tablist" aria-label="Poster steps">{steps.map(([k, l, ic]) => tabBtn(k, l, ic, true))}</nav>
        <aside className="hidden md:block md:col-start-2 md:row-start-1 p-4 overflow-y-auto border-r border-[#12121122] bg-white" aria-label={steps[si][1]}>{stepBody}{nextBack}</aside>
        {/* phone: the open tool is a sheet under the poster; tap the open tab or the handle to fold it away */}
        {sheet && (
          <div className="md:hidden bg-white rounded-t-2xl shadow-[0_-4px_14px_#0003] max-h-[42vh] overflow-y-auto px-3 pb-2" aria-label={steps[si][1]}>
            <button type="button" aria-label="Fold the tools away" onClick={() => setSheet(false)} className="pp block w-full py-2"><span className="block w-9 h-1 rounded bg-[#bbb] mx-auto" /></button>
            {stepBody}{nextBack}
          </div>
        )}
      </div>

      {/* phone tab bar */}
      <nav className="md:hidden shrink-0 flex bg-white border-t border-[#12121133]" role="tablist" aria-label="Poster steps">{steps.map(([k, l, ic]) => tabBtn(k, l, ic, false))}</nav>

      {shareOpen && (
        <div role="dialog" aria-modal="true" aria-label="Share the poster" className="fixed inset-0 z-50 bg-black/50 flex items-end md:items-center justify-center p-3">
          <div className="bg-[#f7f4ed] rounded-2xl p-5 max-w-lg w-full space-y-4">
            <div className="flex items-center"><h2 className="text-xl font-semibold">Share the poster</h2><span className="flex-1" /><button type="button" className={btn} onClick={() => setShareOpen(false)}>Close</button></div>
            {finish}
          </div>
        </div>
      )}

      {evOpen && (
        <div role="dialog" aria-modal="true" aria-label="Choose the event" className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-[#f7f4ed] rounded-2xl p-5 max-w-2xl w-full max-h-[90vh] overflow-y-auto space-y-4">
            <div className="flex items-center"><h2 className="text-xl font-semibold">What is this poster for?</h2><span className="flex-1" /><button type="button" className={btn} onClick={() => setEvOpen(false)}>Close</button></div>
            <p className="text-sm opacity-80">Pick an event, or type a new one. The title, date, time and place on the poster come from it, and the poster comes down when the event ends.</p>
            {evErr && <p role="alert" className="text-sm font-semibold">{evErr}</p>}
            <div className="space-y-2">
              <p className="text-sm font-semibold">Upcoming events</p>
              {evList === null && <p className="text-sm opacity-80">Loading…</p>}
              {evList?.length === 0 && <p className="text-sm opacity-80">No upcoming events yet. Add one below.</p>}
              <ul className="space-y-1.5">
                {evList?.map(e => (
                  <li key={e.id}><button type="button" onClick={() => applyEvent(e)} className="pp w-full text-left bg-white border border-[#12121133] rounded-xl px-3 py-2 min-h-12 text-sm"><b className="text-base font-semibold">{e.title}</b><br />{new Date(e.startAt).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}{e.place ? ` · ${e.place}` : ''}</button></li>
                ))}
              </ul>
            </div>
            <div className="space-y-2 border-t border-[#12121133] pt-4">
              <p className="text-sm font-semibold">A new event</p>
              <label className="block text-xs opacity-80">Name<input className={field} maxLength={100} value={nd.title} onChange={e => setNd({ ...nd, title: e.target.value })} /></label>
              <div className="grid grid-cols-2 gap-2">
                <label className="text-xs opacity-80">Starts<input type="datetime-local" className={field} value={nd.start} onChange={e => setNd({ ...nd, start: e.target.value, end: nd.end || toInput(new Date(e.target.value).getTime() + 3600_000) })} /></label>
                <label className="text-xs opacity-80">Ends<input type="datetime-local" className={field} value={nd.end} onChange={e => setNd({ ...nd, end: e.target.value })} /></label>
              </div>
              <label className="block text-xs opacity-80">Where (optional)<input className={field} maxLength={120} value={nd.place} onChange={e => setNd({ ...nd, place: e.target.value })} /></label>
              <button type="button" className={btnPrimary} onClick={makeEvent}>Use this event</button>
              <p className="text-xs opacity-70">A new event is added to the events page when you publish the poster.</p>
            </div>
          </div>
        </div>
      )}

      {all.open && (
        <div role="dialog" aria-modal="true" aria-label="All sizes" className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-[#f7f4ed] rounded-2xl p-5 max-w-5xl w-full max-h-[92vh] overflow-y-auto space-y-3">
            <div className="flex items-center"><h2 className="text-xl font-semibold">All sizes</h2><span className="flex-1" /><button type="button" className={btn} onClick={() => setAll({ open: false, imgs: [] })}>Close</button></div>
            {all.imgs.length === 0 && <p className="text-sm opacity-80">Drawing…</p>}
            <div className="grid gap-4 sm:grid-cols-3 items-end">
              {all.imgs.map(i => (
                <figure key={i.f} className="space-y-1.5">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={i.url} alt="" className="w-full rounded shadow bg-white" />
                  <figcaption className="text-sm text-center">{FORMAT_NAMES.find(f => f[0] === i.f)?.[1]}</figcaption>
                </figure>
              ))}
            </div>
          </div>
        </div>
      )}

      {pubOpen && (
        <div role="dialog" aria-modal="true" aria-label="Published posters" className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-[#f7f4ed] rounded-2xl p-5 max-w-3xl w-full max-h-[88vh] overflow-y-auto space-y-3">
            <div className="flex items-center"><h2 className="text-xl font-semibold">Published posters</h2><span className="flex-1" /><button type="button" className={btn} onClick={() => setPubOpen(false)}>Close</button></div>
            <p className="text-sm opacity-80">The newest few take turns in the slot (up to 6). Hide one to take it off the home page without losing it.</p>
            {pubs.length === 0 && <p className="text-base opacity-80">Nothing published yet.</p>}
            <ul className="grid gap-3 sm:grid-cols-2">
              {pubs.map(p => (
                <li key={p.id} className="bg-white border border-[#12121122] rounded-xl p-3 flex gap-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.imageUrl} alt="" className="w-16 rounded" />
                  <div className="space-y-2 text-sm">
                    <p className="text-base">{p.title}</p>
                    <p className="opacity-80">{p.showing ? 'On the home page' : p.active ? 'Expired' : 'Hidden'}{p.expiresAt ? ` · down ${new Date(p.expiresAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}` : ''}</p>
                    <div className="flex gap-2">
                      <button type="button" className={btn} onClick={() => act(p.active ? 'hide' : 'show', p.id)}>{p.active ? 'Hide' : 'Show'}</button>
                      <button type="button" className={btn} onClick={() => { if (confirm(`Delete "${p.title}" for good?`)) act('remove', p.id) }}>Delete</button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {ig.open && (
        <div role="dialog" aria-modal="true" aria-label="Publish to Instagram" className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-[#f7f4ed] rounded-2xl p-6 max-w-3xl w-full max-h-[92vh] overflow-y-auto space-y-5">
            <h2 className="text-2xl font-semibold">Publish to Instagram</h2>
            <div className="grid md:grid-cols-[220px_1fr] gap-6">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {ig.preview && <img src={ig.preview} alt="What will be posted" className="w-full rounded-lg shadow" />}
              <div className="space-y-4 text-base">
                {igKind ? <>
                  <p>This will be sent to the Babson Sound Instagram account as a <b>{igKind === 'story' ? 'Story (saved to the Radio highlight)' : 'post'}</b>, exactly as shown. Size {size.w} x {size.h}.</p>
                  <label className="block text-sm">Caption (optional)<textarea className={field + ' py-2'} rows={4} maxLength={2200} value={ig.caption} onChange={e => setIg(x => ({ ...x, caption: e.target.value }))} /></label>
                </> : <p>Print posters cannot go to Instagram. Change the size to Instagram post or Story first.</p>}
                {ig.ready === false && (
                  <div className="rounded-xl border border-[#12121144] bg-white p-4 space-y-2">
                    <p className="font-semibold">Not connected yet</p>
                    <p>Nothing will be posted. To turn this on someone needs to set up an Instagram Business or Creator account for Babson Sound, a Meta app with the Instagram API, and a long-lived access token.</p>
                  </div>
                )}
                {ig.note && <p role="status" className="font-semibold">{ig.note}</p>}
              </div>
            </div>
            <div className="flex flex-wrap gap-3 justify-end">
              <button type="button" className={btn} onClick={() => setIg(x => ({ ...x, open: false }))}>Close</button>
              <button type="button" className={btnPrimary} disabled={!igKind || ig.ready !== true || ig.busy} onClick={sendInstagram}>{ig.busy ? 'Posting…' : 'Post it now'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
