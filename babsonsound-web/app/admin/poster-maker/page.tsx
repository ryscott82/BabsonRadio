'use client'

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/contexts/AuthContext'
import { api, apiGet } from '@/lib/auth'
import { uploadImage } from '@/lib/image'
import {
  canvasJpeg, canvasPng, EFFECT_PRESETS, MAX_INFO, pdfFromCanvas, renderPoster, sizeOf, TEXTURE_FILES, TEXTURES,
  type BlockType, type Colorway, type FontChoice, type Format, type Hit, type LayerId, type Layout, type Look, type PosterSpec, type Tint,
} from '@/lib/posterMaker'
import { BACKDROPS, drawBackdrop, loadStockPhotos, type StockPhoto } from '@/lib/posterBackdrops'
import { BRAND_COLORS, shuffleSpec, type Background } from '@/lib/posterShuffle'

interface Pub { id: string; title: string; imageUrl: string; ar: number; createdAt: number; expiresAt: number; active: boolean; showing: boolean }
interface Snap { sp: PosterSpec; bg: Background }

const START: PosterSpec = {
  look: 'sound', format: 'post', colorway: 'dark', layout: 'stack', kicker: 'Babson Sound presents', title: 'Open\nMic Night', subtitle: 'Come play, read or just listen', body: '',
  block: {
    type: 'info', info: [{ label: 'When', value: 'Thu, Dec 11' }, { label: 'Time', value: '7 pm' }, { label: 'Where', value: 'Reynolds Campus Center' }],
    list: ['Stream live music', 'Meet the crew'], steps: [{ title: 'Get trained', text: '' }, { title: 'Book a slot', text: '' }, { title: 'Go live', text: '' }], roles: [{ name: 'Host', text: 'Runs the show' }, { name: 'Producer', text: 'Keeps it on time' }],
  },
  cta: { text: '', sub: '' }, trainingLine: false, texture: 'auto', photo: null, tint: 'green', strength: 0.9, card: null, cardTint: 'none', cardStrength: 0.8,
  beaver: true, eq: true, tilt: true,
  lcd: { on: true, big: 'On air', bigLive: true, topLeft: 'Studio booth', topRight: 'Tue Nov 17  7:00 PM', bottomLeft: 'Your show', bottomRight: 'with you', sideLabel: 'Time remaining', sideValue: '50:00' },
  corners: { date: '', time: '', bottomLeft: '', bottomRight: '' }, effects: EFFECT_PRESETS.none, qrUrl: '', qrLabel: '',
  font: 'auto', inkColor: null, accentColor: null, moves: {},
}

const LAYER_NAMES: Record<LayerId, string> = { kicker: 'Small line', title: 'Title', subtitle: 'What it is', body: 'More words', block: 'Boxes', cta: 'Button line', card: 'Photo card', lcd: 'Studio screen', training: 'Training line', footer: 'Logo and footer' }
const TINTS: [Tint, string][] = [['green', 'Green'], ['dark-green', 'Dark green'], ['black', 'Black'], ['neon', 'Light green'], ['onair', 'On Air red'], ['mono', 'Mono'], ['none', 'None']]
const FORMAT_NAMES: [Format, string][] = [['post', 'Instagram post (4:5)'], ['story', 'Story (9:16)'], ['print', 'Print poster (8.5 x 11)']]

const PAPER = '#f7f4ed', INK = '#121211', DK = '#173d1c', GREEN = '#2fa36f'
const field = 'w-full rounded-[10px] border border-[#12121144] bg-white px-3 min-h-11 text-base text-[#121211]'
const btn = 'pp inline-flex items-center justify-center min-h-11 px-5 rounded-[10px] border border-[#12121166] bg-white text-[#121211] text-base whitespace-nowrap disabled:opacity-40'
const btnPrimary = 'pp inline-flex items-center justify-center min-h-11 px-5 rounded-[10px] bg-[#173d1c] text-[#f7f4ed] border border-[#173d1c] text-base whitespace-nowrap disabled:opacity-40'

function Pick<T extends string>({ v, set, opts }: { v: T; set: (v: T) => void; opts: [T, string][] }) {
  return <div className="flex flex-wrap gap-3">{opts.map(([k, l]) => (
    <button key={k} type="button" onClick={() => set(k)} aria-pressed={v === k} className={`pp px-4 min-h-10 rounded-[10px] border text-base ${v === k ? 'bg-[#173d1c] text-[#f7f4ed] border-[#173d1c]' : 'bg-white text-[#121211] border-[#12121166]'}`}>{l}</button>
  ))}</div>
}
const Group = ({ title, children }: { title: string; children: ReactNode }) => <div className="space-y-3 pb-5"><p className="text-sm opacity-70">{title}</p>{children}</div>
function Check({ on, set, children }: { on: boolean; set: (v: boolean) => void; children: ReactNode }) {
  return <label className="flex items-center gap-3 min-h-10 text-base"><input type="checkbox" className="w-5 h-5" checked={on} onChange={e => set(e.target.checked)} />{children}</label>
}
function Colors({ value, set, allowNone }: { value: string | null; set: (v: string | null) => void; allowNone?: string }) {
  return (
    <div className="flex flex-wrap gap-3 items-center">
      {allowNone && <button type="button" onClick={() => set(null)} aria-pressed={value === null} className={`pp px-3 min-h-9 rounded-[10px] border text-sm ${value === null ? 'bg-[#173d1c] text-[#f7f4ed] border-[#173d1c]' : 'border-[#12121166]'}`}>{allowNone}</button>}
      {BRAND_COLORS.map(c => (
        <button key={c.hex} type="button" title={c.name} aria-label={c.name} aria-pressed={value === c.hex} onClick={() => set(c.hex)}
          className="pp w-9 h-9 rounded-full" style={{ background: c.hex, border: '2px solid #12121144', outline: value === c.hex ? `3px solid ${DK}` : 'none', outlineOffset: 2 }} />
      ))}
    </div>
  )
}
function Slider({ v, set, label }: { v: number; set: (v: number) => void; label: string }) {
  return <label className="block text-base">{label}<input type="range" className="w-full" min={0} max={1} step={0.05} value={v} onChange={e => set(Number(e.target.value))} /></label>
}
function BackdropThumb({ id, on, onPick, label }: { id: string; on: boolean; onPick: () => void; label: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => { const c = ref.current; if (!c) return; c.width = 160; c.height = 200; c.getContext('2d')!.drawImage(drawBackdrop(id, 320, 400), 0, 0, 160, 200) }, [id])
  return <button type="button" onClick={onPick} aria-pressed={on} aria-label={label} className="pp block rounded-lg overflow-hidden" style={{ outline: on ? `3px solid ${DK}` : '1px solid #12121133', outlineOffset: 1 }}><canvas ref={ref} className="w-full h-auto block" /></button>
}

type Left = 'essentials' | 'textures' | 'photos' | 'extras'
type Pane = 'design' | 'text' | 'size' | 'finish'

// Poster maker: one page for posters, Instagram posts and stories. Design options on the left, words on the right, the poster in the middle.
export default function PosterMakerPage() {
  const { user, isDirector: isDir, isArts, loading } = useAuth()
  const isDirector = isDir || isArts // E-board, BabsonARTS and Admins
  const router = useRouter()
  const [h, setH] = useState<{ past: Snap[]; cur: Snap; future: Snap[] }>({ past: [], cur: { sp: START, bg: { kind: 'none' } }, future: [] })
  const sp = h.cur.sp, bg = h.cur.bg
  const [left, setLeft] = useState<Left>('essentials')
  const [pane, setPane] = useState<Pane>('design')
  const [warn, setWarn] = useState<string[]>([])
  const [hits, setHits] = useState<{ hits: Hit[]; w: number; h: number }>({ hits: [], w: 1080, h: 1350 })
  const [sel, setSel] = useState<LayerId | null>(null)
  const [guides, setGuides] = useState<{ x: boolean; y: boolean }>({ x: false, y: false })
  const [stock, setStock] = useState<StockPhoto[]>([])
  const [name, setName] = useState('')
  const [until, setUntil] = useState('')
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
      do { again.current = false; const r = await renderPoster(cv.current, specRef.current); setWarn(r.warnings); setHits({ hits: r.hits, w: r.w, h: r.h }) } while (again.current)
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
  const resetLayer = (id: LayerId) => commit(s => { const mv = { ...s.sp.moves }; delete mv[id]; return { ...s, sp: { ...s.sp, moves: mv } } })

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null
      if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); return }
      const d = e.key === 'ArrowLeft' ? [-1, 0] : e.key === 'ArrowRight' ? [1, 0] : e.key === 'ArrowUp' ? [0, -1] : e.key === 'ArrowDown' ? [0, 1] : null
      if (d && sel) { e.preventDefault(); const st = e.shiftKey ? 0.01 : 0.002; moveBy(sel, d[0] * st, d[1] * st) }
      if (e.key === 'Escape') setSel(null)
    }
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k)
  })

  // Backgrounds
  const bitmapFor = async (b: Background): Promise<ImageBitmap | null> => {
    if (b.kind === 'backdrop') return createImageBitmap(drawBackdrop(b.id, 1080, 1350))
    if (b.kind === 'stock') { const s = stock.find(x => x.id === b.id); return s ? createImageBitmap(await (await fetch(s.src)).blob()) : null }
    return null
  }
  const chooseBg = async (b: Background) => {
    try { const photo = await bitmapFor(b); commit(s => ({ sp: { ...s.sp, photo }, bg: photo ? b : { kind: 'none' } })) } catch { setErr('That background could not be loaded.') }
  }
  const onUpload = async (f: File | undefined, key: 'photo' | 'card') => {
    if (!f) return
    try { const bmp = await createImageBitmap(f); commit(s => ({ sp: { ...s.sp, [key]: bmp }, bg: key === 'photo' ? { kind: 'none' } : s.bg })) } catch { setErr('That picture could not be read. Try a JPEG or PNG.') }
  }
  const shuffle = async () => {
    const r = shuffleSpec(sp, { backdrops: BACKDROPS.map(b => b.id), stock: stock.map(s => s.id) })
    try {
      const photo = await bitmapFor(r.background)
      commit(s => ({ sp: { ...s.sp, ...r.patch, photo }, bg: photo ? r.background : { kind: 'none' } })); setSel(null)
    } catch { setErr('Shuffle could not load a background. Try again.') }
  }

  // Dragging and resizing on the poster
  const wrap = useRef<HTMLDivElement>(null)
  const toPoster = (e: React.PointerEvent) => { const r = wrap.current!.getBoundingClientRect(); return { x: (e.clientX - r.left) * hits.w / r.width, y: (e.clientY - r.top) * hits.h / r.height } }
  const selHit = sel ? hits.hits.find(x => x.id === sel) : undefined
  const onDown = (e: React.PointerEvent) => {
    const p = toPoster(e), start = h.cur
    const hit = [...hits.hits].reverse().find(x => p.x >= x.x && p.x <= x.x + x.w && p.y >= x.y && p.y <= x.y + x.h)
    if (!hit) { setSel(null); return }
    const m = sp.moves[hit.id] ?? { dx: 0, dy: 0, scale: 1 }
    setSel(hit.id)
    drag.current = { mode: 'move', id: hit.id, px: p.x, py: p.y, start, box: hit, scale0: m.scale, dx0: m.dx, dy0: m.dy }
    wrap.current?.setPointerCapture(e.pointerId)
  }
  const onHandleDown = (e: React.PointerEvent) => {
    if (!selHit || !sel) return
    e.stopPropagation()
    const p = toPoster(e), m = sp.moves[sel] ?? { dx: 0, dy: 0, scale: 1 }
    drag.current = { mode: 'size', id: sel, px: p.x, py: p.y, start: h.cur, box: selHit, scale0: m.scale, dx0: m.dx, dy0: m.dy }
    wrap.current?.setPointerCapture(e.pointerId)
  }
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current; if (!d) return
    const p = toPoster(e)
    if (d.mode === 'move') {
      let dx = d.dx0 + (p.x - d.px) / hits.w, dy = d.dy0 + (p.y - d.py) / hits.h
      // snap the middle of the thing to the middle of the poster
      const cx = d.box.x + d.box.w / 2 + (dx - d.dx0) * hits.w, cy = d.box.y + d.box.h / 2 + (dy - d.dy0) * hits.h
      const sx = Math.abs(cx - hits.w / 2) < hits.w * 0.012, sy = Math.abs(cy - hits.h / 2) < hits.h * 0.012
      if (sx) dx += (hits.w / 2 - cx) / hits.w
      if (sy) dy += (hits.h / 2 - cy) / hits.h
      setGuides({ x: sx, y: sy })
      live(s => ({ ...s, sp: { ...s.sp, moves: { ...s.sp.moves, [d.id]: { dx, dy, scale: d.scale0 } } } }))
    } else {
      const wNew = Math.max(hits.w * 0.06, p.x - d.box.x), scale = Math.min(2, Math.max(0.3, d.scale0 * wNew / d.box.w))
      live(s => ({ ...s, sp: { ...s.sp, moves: { ...s.sp.moves, [d.id]: { dx: d.dx0, dy: d.dy0, scale } } } }))
    }
  }
  const onUp = () => {
    const d = drag.current; drag.current = null; setGuides({ x: false, y: false })
    if (d) setH(p => ({ past: [...p.past.slice(-60), d.start], cur: p.cur, future: [] }))
  }

  const save = (b: Blob, ext: string) => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `${(name || sp.title || 'poster').replace(/\W+/g, '-')}.${ext}`; a.click() }
  async function publish() {
    if (!cv.current) return
    setBusy(true); setErr(''); setMsg('')
    try {
      const up = await uploadImage(new File([await canvasJpeg(cv.current, 0.9)], 'poster.jpg', { type: 'image/jpeg' }), 'slot')
      const size = sizeOf(sp.format)
      const r = await api<{ posters: Pub[] }>('/api/admin/posters', {
        action: 'publish', title: name || sp.title.replace(/\n/g, ' '), ar: size.h / size.w, imageUrl: up.url, imagePath: up.path,
        expiresAt: until ? new Date(until + 'T23:59:00').getTime() : 0,
      })
      setPubs(r.posters); setMsg('Published. It shows on the top left shelf of the home page within a few minutes.')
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
    if (!cv.current) return
    setIg({ open: true, ready: null, caption: ig.caption, busy: false, note: '', preview: cv.current.toDataURL('image/jpeg', 0.7) })
    try { const r = await apiGet<{ ready: boolean }>('/api/admin/instagram-post'); setIg(x => ({ ...x, ready: r.ready })) } catch { setIg(x => ({ ...x, ready: false, note: 'Could not check the Instagram connection.' })) }
  }
  async function sendInstagram() {
    if (!cv.current || !igKind) return
    setIg(x => ({ ...x, busy: true, note: '' }))
    try {
      const up = await uploadImage(new File([await canvasJpeg(cv.current, 0.92)], 'poster.jpg', { type: 'image/jpeg' }), 'slot')
      const r = await api<{ ok: boolean; reason?: string }>('/api/admin/instagram-post', { kind: igKind, imageUrl: up.url, imagePath: up.path, caption: ig.caption })
      setIg(x => ({ ...x, busy: false, note: r.ok ? 'Sent to Instagram.' : 'Instagram is not connected yet, so nothing was posted.' }))
    } catch (e) { setIg(x => ({ ...x, busy: false, note: e instanceof Error ? e.message : 'Could not post.' })) }
  }

  if (loading || !isDirector) return null
  const b = sp.block, m = sel ? sp.moves[sel] : undefined
  const size = sizeOf(sp.format)

  // ------------------------------------------------------------ left: design
  const essentials = (
    <>
      <Group title="Look"><Pick<Look> v={sp.look} set={v => set('look', v)} opts={[['sound', 'Sound (the club)'], ['radio', 'Radio (the station)'], ['studio', 'Studio (the gear)']]} /></Group>
      <Group title="Colors"><Pick<Colorway> v={sp.colorway} set={v => set('colorway', v)} opts={[['dark', 'Dark'], ['white', 'White'], ['mono', 'Black and white']]} /></Group>
      <Group title="Layout"><Pick<Layout> v={sp.layout} set={v => set('layout', v)} opts={[['stack', 'Stack'], ['centered', 'Centered'], ['bottom', 'Title low'], ['corners', 'Corners']]} /></Group>
      <Group title="Accent color (bands, shadows, labels)"><Colors value={sp.accentColor} set={v => set('accentColor', v)} allowNone="The look's own" /></Group>
      {hasPhoto && <>
        <Group title="Tint on the background picture"><Pick<Tint> v={sp.tint} set={v => set('tint', v)} opts={TINTS} /></Group>
        <Group title="Tint strength"><Slider label="" v={sp.strength} set={v => set('strength', v)} /></Group>
      </>}
      <p className="text-sm opacity-70">Textures, photos and extras each have their own tab.</p>
    </>
  )
  const textures = (
    <Group title="Texture behind everything">
      {hasPhoto && <p className="text-base">A picture is covering the texture. <button type="button" className="underline" onClick={() => commit(s => ({ sp: { ...s.sp, photo: null }, bg: { kind: 'none' } }))}>Remove the picture</button></p>}
      <div className="grid grid-cols-3 gap-3">
        {TEXTURES.map(([k, l]) => (
          <button key={k} type="button" onClick={() => commit(s => ({ sp: { ...s.sp, texture: k, photo: null }, bg: { kind: 'none' } }))} aria-pressed={sp.texture === k && !hasPhoto} className="pp text-left space-y-1">
            <span className="block aspect-square rounded-lg" style={{ background: TEXTURE_FILES[k] ? `center / cover url(/poster-kit/${TEXTURE_FILES[k]})` : k === 'paper' ? '#fff' : '#ddd', outline: sp.texture === k && !hasPhoto ? `3px solid ${DK}` : '1px solid #12121133', outlineOffset: 1 }} />
            <span className="block text-sm">{l}</span>
          </button>
        ))}
      </div>
    </Group>
  )
  const photos = (
    <>
      <Group title="Stock photos">
        {stock.length === 0 ? <p className="text-base opacity-80">No stock photos are loaded yet. Photos listed in public/poster-kit/stock/photos.json show up here. Use the brand backgrounds below or upload your own.</p> : (
          <div className="grid grid-cols-3 gap-3">
            {stock.map(s => (
              // eslint-disable-next-line @next/next/no-img-element
              <button key={s.id} type="button" onClick={() => chooseBg({ kind: 'stock', id: s.id })} aria-pressed={bg.kind === 'stock' && bg.id === s.id} aria-label={s.label} className="pp block rounded-lg overflow-hidden aspect-[4/5]" style={{ outline: bg.kind === 'stock' && bg.id === s.id ? `3px solid ${DK}` : '1px solid #12121133', outlineOffset: 1 }}><img src={s.src} alt="" className="w-full h-full object-cover" /></button>
            ))}
          </div>
        )}
      </Group>
      <Group title="Brand backgrounds">
        <div className="grid grid-cols-3 gap-3">{BACKDROPS.map(d => <BackdropThumb key={d.id} id={d.id} label={d.label} on={bg.kind === 'backdrop' && bg.id === d.id} onPick={() => chooseBg({ kind: 'backdrop', id: d.id })} />)}</div>
      </Group>
      <Group title="Your own photo">
        <input type="file" accept="image/*" className="text-base" onChange={e => onUpload(e.target.files?.[0], 'photo')} />
        {hasPhoto && <button type="button" className={btn} onClick={() => commit(s => ({ sp: { ...s.sp, photo: null }, bg: { kind: 'none' } }))}>Remove the background picture</button>}
      </Group>
      {sp.layout !== 'corners' && (
        <Group title="Framed photo card in the middle">
          <input type="file" accept="image/*" className="text-base" onChange={e => onUpload(e.target.files?.[0], 'card')} />
          {sp.card && <>
            <Pick<Tint> v={sp.cardTint} set={v => set('cardTint', v)} opts={[['none', 'None'], ...TINTS.filter(t => t[0] !== 'none')]} />
            <Slider label="Tint strength" v={sp.cardStrength} set={v => set('cardStrength', v)} />
            <button type="button" className={btn} onClick={() => set('card', null)}>Remove the card photo</button>
          </>}
        </Group>
      )}
    </>
  )
  const extras = (
    <>
      <Group title="Stickers and bits">
        <Check on={sp.tilt} set={v => set('tilt', v)}>Tilt cards, bands and stickers a little</Check>
        {(radio || studio) && <Check on={sp.beaver} set={v => set('beaver', v)}>Beaver sticker over the title</Check>}
        {radio && <Check on={sp.eq} set={v => set('eq', v)}>Level meter along the bottom</Check>}
      </Group>
      <Group title="Rough look (less refined, like a screenshot or photocopy)">
        <Pick v={Object.entries(EFFECT_PRESETS).find(([, v]) => v === sp.effects)?.[0] ?? 'custom'} set={k => k !== 'custom' && set('effects', EFFECT_PRESETS[k])} opts={[['none', 'Clean'], ['rough', 'Rough'], ['photocopy', 'Photocopy'], ['screenshot', 'Screenshot']]} />
        {(['blur', 'compress', 'noise'] as const).map(k => <Slider key={k} label={k === 'blur' ? 'Blur' : k === 'compress' ? 'Compression' : 'Grain'} v={sp.effects[k]} set={v => set('effects', { ...sp.effects, [k]: v })} />)}
      </Group>
      {sp.format === 'print' && (
        <Group title="QR code (print only)">
          <label className="block text-base">Where it goes (blank: {sp.look === 'sound' ? 'belong.babson.edu/bcr' : 'babsonradio.com'})<input className={field} maxLength={200} placeholder="https://" value={sp.qrUrl} onChange={e => set('qrUrl', e.target.value)} /></label>
          <label className="block text-base">Words beside it<input className={field} maxLength={40} value={sp.qrLabel} onChange={e => set('qrLabel', e.target.value)} /></label>
        </Group>
      )}
      {studio && sp.layout !== 'corners' && (
        <Group title="Studio screen">
          <Check on={sp.lcd.on} set={v => set('lcd', { ...sp.lcd, on: v })}>Show the screen</Check>
          {sp.lcd.on && <div className="grid grid-cols-2 gap-3">
            <label className="text-base">Big word<input className={field} maxLength={14} value={sp.lcd.big} onChange={e => set('lcd', { ...sp.lcd, big: e.target.value })} /></label>
            <label className="flex items-end gap-2 pb-2 text-base"><input type="checkbox" className="w-5 h-5" checked={sp.lcd.bigLive} onChange={e => set('lcd', { ...sp.lcd, bigLive: e.target.checked })} /> Live red</label>
            {([['topLeft', 'Top left'], ['topRight', 'Top right'], ['bottomLeft', 'Bottom left'], ['bottomRight', 'Bottom right'], ['sideLabel', 'Side label'], ['sideValue', 'Side number']] as const).map(([k, l]) => (
              <label key={k} className="text-base">{l}<input className={field} maxLength={30} value={sp.lcd[k]} onChange={e => set('lcd', { ...sp.lcd, [k]: e.target.value })} /></label>
            ))}
          </div>}
        </Group>
      )}
    </>
  )

  // ------------------------------------------------------------ right: words
  const arr = <T,>(a: T[], i: number, v: Partial<T>) => a.map((x, j) => (j === i ? { ...x, ...v } : x))
  const rm = 'pp px-3 min-h-11 rounded-[10px] border border-[#12121166] bg-white'
  const words = (
    <>
      <Group title="Font"><Pick<FontChoice> v={sp.font} set={v => set('font', v)} opts={[['auto', "The look's own"], ['barlow', 'Barlow'], ['casey', 'Casey'], ['mixed', 'Casey title, Barlow text']]} /></Group>
      <Group title="Text color"><Colors value={sp.inkColor} set={v => set('inkColor', v)} allowNone="The look's own" /></Group>
      <label className="block space-y-2 pb-5 text-sm opacity-90">Small line above the title<input className={field} maxLength={60} value={sp.kicker} onChange={e => set('kicker', e.target.value)} /></label>
      <label className="block space-y-2 pb-5 text-sm opacity-90">Title (four words or fewer; a new line is fine)<textarea className={field + ' py-2'} rows={2} maxLength={60} value={sp.title} onChange={e => set('title', e.target.value)} /></label>
      <label className="block space-y-2 pb-5 text-sm opacity-90">What it is<input className={field} maxLength={80} value={sp.subtitle} onChange={e => set('subtitle', e.target.value)} /></label>
      {sp.layout !== 'corners' && <label className="block space-y-2 pb-5 text-sm opacity-90">More words (160 characters at most)<textarea className={field + ' py-2'} rows={2} maxLength={160} value={sp.body} onChange={e => set('body', e.target.value)} /></label>}
      {sp.layout === 'corners' ? (
        <div className="grid grid-cols-2 gap-3 pb-5">
          {([['date', 'Date (top right)'], ['time', 'Time (top right)'], ['bottomLeft', 'Bottom left'], ['bottomRight', 'Bottom right']] as const).map(([k, l]) => (
            <label key={k} className="text-sm">{l}<input className={field} maxLength={40} value={sp.corners[k]} onChange={e => set('corners', { ...sp.corners, [k]: e.target.value })} /></label>
          ))}
        </div>
      ) : (
        <>
          <Group title="Boxes"><Pick<BlockType> v={b.type} set={v => setBlock({ type: v })} opts={[['none', 'None'], ['info', 'Details'], ['list', 'List'], ['steps', 'Steps'], ['roles', 'Roles']]} /></Group>
          <div className="space-y-3 pb-5">
            {b.type === 'info' && <>
              {b.info.map((x, i) => (
                <div key={i} className="grid grid-cols-[1fr_2fr_auto] gap-2">
                  <input aria-label={`Box ${i + 1} title`} className={field} placeholder="When" maxLength={16} value={x.label} onChange={e => setBlock({ info: arr(b.info, i, { label: e.target.value }) })} />
                  <input aria-label={`Box ${i + 1} text`} className={field} placeholder="Thu, Dec 11" maxLength={40} value={x.value} onChange={e => setBlock({ info: arr(b.info, i, { value: e.target.value }) })} />
                  <button type="button" className={rm} onClick={() => setBlock({ info: b.info.filter((_, j) => j !== i) })}>Remove</button>
                </div>
              ))}
              {b.info.length < MAX_INFO && <button type="button" className={btn} onClick={() => setBlock({ info: [...b.info, { label: '', value: '' }] })}>Add a box</button>}
            </>}
            {b.type === 'list' && <>
              {b.list.map((x, i) => (
                <div key={i} className="grid grid-cols-[1fr_auto] gap-2">
                  <input aria-label={`Card ${i + 1}`} className={field} maxLength={40} value={x} onChange={e => setBlock({ list: b.list.map((y, j) => (j === i ? e.target.value : y)) })} />
                  <button type="button" className={rm} onClick={() => setBlock({ list: b.list.filter((_, j) => j !== i) })}>Remove</button>
                </div>
              ))}
              {b.list.length < 6 && <button type="button" className={btn} onClick={() => setBlock({ list: [...b.list, ''] })}>Add a card (2 to 6)</button>}
            </>}
            {b.type === 'steps' && <>
              {b.steps.map((x, i) => (
                <div key={i} className="grid grid-cols-[1fr_2fr_auto] gap-2">
                  <input aria-label={`Step ${i + 1} title`} className={field} placeholder="Get trained" maxLength={20} value={x.title} onChange={e => setBlock({ steps: arr(b.steps, i, { title: e.target.value }) })} />
                  <input aria-label={`Step ${i + 1} text`} className={field} placeholder="A short line (optional)" maxLength={60} value={x.text} onChange={e => setBlock({ steps: arr(b.steps, i, { text: e.target.value }) })} />
                  <button type="button" className={rm} onClick={() => setBlock({ steps: b.steps.filter((_, j) => j !== i) })}>Remove</button>
                </div>
              ))}
              {b.steps.length < 4 && <button type="button" className={btn} onClick={() => setBlock({ steps: [...b.steps, { title: '', text: '' }] })}>Add a step (2 to 4)</button>}
              {studio && <p className="text-sm opacity-80">In Studio the last step is the red live key.</p>}
            </>}
            {b.type === 'roles' && <>
              {b.roles.map((x, i) => (
                <div key={i} className="grid grid-cols-[1fr_2fr_auto] gap-2">
                  <input aria-label={`Role ${i + 1} name`} className={field} placeholder="Host" maxLength={20} value={x.name} onChange={e => setBlock({ roles: arr(b.roles, i, { name: e.target.value }) })} />
                  <input aria-label={`Role ${i + 1} text`} className={field} placeholder="What they do" maxLength={60} value={x.text} onChange={e => setBlock({ roles: arr(b.roles, i, { text: e.target.value }) })} />
                  <button type="button" className={rm} onClick={() => setBlock({ roles: b.roles.filter((_, j) => j !== i) })}>Remove</button>
                </div>
              ))}
              {b.roles.length < 4 && <button type="button" className={btn} onClick={() => setBlock({ roles: [...b.roles, { name: '', text: '' }] })}>Add a role (2 to 4)</button>}
            </>}
          </div>
          <div className="grid grid-cols-2 gap-3 pb-5">
            <label className="text-sm">Button line<input className={field} maxLength={30} value={sp.cta.text} onChange={e => set('cta', { ...sp.cta, text: e.target.value })} /></label>
            <label className="text-sm">Under the button<input className={field} maxLength={40} value={sp.cta.sub} onChange={e => set('cta', { ...sp.cta, sub: e.target.value })} /></label>
          </div>
        </>
      )}
      <Check on={sp.trainingLine} set={v => set('trainingLine', v)}>Add the training line (required for studio trainings)</Check>
    </>
  )
  const sizePicker = <Pick<Format> v={sp.format} set={v => set('format', v)} opts={FORMAT_NAMES} />
  const finish = (
    <div className="space-y-4">
      <div className="grid sm:grid-cols-2 gap-3">
        <label className="block text-sm">Name (so you can find it later)<input className={field} maxLength={80} value={name} onChange={e => setName(e.target.value)} placeholder={sp.title.replace(/\n/g, ' ')} /></label>
        <label className="block text-sm">Take it off the home page on (optional)<input type="date" className={field} value={until} onChange={e => setUntil(e.target.value)} /></label>
      </div>
      <div className="flex flex-wrap gap-3">
        <button type="button" onClick={async () => cv.current && save(await canvasPng(cv.current), 'png')} className={btn}>Download picture</button>
        {sp.format === 'print' && <button type="button" onClick={async () => cv.current && save(await pdfFromCanvas(cv.current), 'pdf')} className={btn}>Download PDF</button>}
        <button type="button" disabled={busy} onClick={publish} className={btn}>{busy ? 'Publishing…' : 'Publish to home page'}</button>
        {isDir && <button type="button" onClick={openInstagram} className={btnPrimary + ' text-lg px-6'}>Publish to Instagram</button>}
      </div>
      <p className="text-sm opacity-75">The e-board can also publish to Instagram, with a preview and a confirmation first.</p>
    </div>
  )

  const leftTabs: [Left, string][] = [['essentials', 'Essentials'], ['textures', 'Textures'], ['photos', 'Photos'], ['extras', 'Extras']]
  const mobTabs: [Pane, string][] = [['design', 'Design'], ['text', 'Text'], ['size', 'Size'], ['finish', 'Finish']]
  const leftPane = (
    <div>
      <div className="flex gap-2 mb-4 lg:hidden overflow-x-auto" role="tablist">
        {leftTabs.map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={left === k} onClick={() => setLeft(k)} className={`pp px-4 min-h-10 rounded-[10px] text-base whitespace-nowrap ${left === k ? 'bg-[#173d1c] text-[#f7f4ed]' : 'bg-[#f7f4ed]'}`}>{l}</button>)}
      </div>
      <h2 className="text-xl font-semibold mb-4 hidden lg:block">{leftTabs.find(t => t[0] === left)![1]}</h2>
      {left === 'essentials' ? essentials : left === 'textures' ? textures : left === 'photos' ? photos : extras}
    </div>
  )

  return (
    <div className="min-h-screen" style={{ background: PAPER, color: INK }}>
      {/* top bar */}
      <div className="flex flex-wrap items-center gap-3 px-4 lg:px-6 py-3 bg-white border-b border-[#12121122]">
        <h1 className="text-2xl font-light mr-2">Poster maker</h1>
        <button type="button" onClick={undo} disabled={!h.past.length} className={btn}>Undo</button>
        <button type="button" onClick={redo} disabled={!h.future.length} className={btn}>Redo</button>
        <button type="button" onClick={shuffle} className="pp inline-flex items-center justify-center min-h-11 px-6 rounded-[10px] text-base font-semibold text-white" style={{ background: GREEN }}>Shuffle everything</button>
        <div className="hidden lg:block ml-auto">
          <label className="flex items-center gap-2 text-base">Size
            <select className={field + ' w-auto'} value={sp.format} onChange={e => set('format', e.target.value as Format)}>{FORMAT_NAMES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
          </label>
        </div>
      </div>
      {err && <p role="alert" className="px-6 pt-3 text-base">{err}</p>}
      {msg && <p role="status" className="px-6 pt-3 text-base">{msg}</p>}

      <div className="flex flex-col lg:grid lg:grid-cols-[76px_320px_minmax(0,1fr)_340px]">
        {/* left rail (desktop) */}
        <nav className="hidden lg:flex flex-col gap-3 p-3 bg-white border-r border-[#12121122]" role="tablist" aria-label="Design menus">
          {leftTabs.map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={left === k} onClick={() => setLeft(k)} className={`pp min-h-14 rounded-[10px] text-sm px-1 ${left === k ? 'bg-[#173d1c] text-[#f7f4ed]' : ''}`}>{l}</button>)}
        </nav>
        <aside className={`${pane === 'design' ? 'block' : 'hidden'} lg:block bg-white p-5 border-r border-[#12121122] lg:max-h-[calc(100vh-9rem)] lg:overflow-y-auto order-2 lg:order-none`}>{leftPane}</aside>

        {/* the poster */}
        <main className="order-1 lg:order-none flex flex-col items-center p-4 gap-3">
          <p className="text-sm opacity-70 text-center max-w-md">Click something to select it, drag to move, drag the corner dot to resize. To change words, use the Text panel.</p>
          <div ref={wrap} className="relative w-full touch-none select-none" style={{ aspectRatio: `${size.w} / ${size.h}`, maxWidth: sp.format === 'story' ? 300 : 440 }}
            onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
            <canvas ref={cv} className="w-full h-full block bg-black/20 shadow-lg" aria-label="Poster preview" />
            {selHit && (
              <div className="absolute pointer-events-none" style={{ left: `${selHit.x / hits.w * 100}%`, top: `${selHit.y / hits.h * 100}%`, width: `${selHit.w / hits.w * 100}%`, height: `${selHit.h / hits.h * 100}%`, border: `2px solid ${GREEN}`, outline: '1px solid #fff' }}>
                <span role="button" aria-label="Resize" onPointerDown={onHandleDown} className="pointer-events-auto absolute -right-3 -bottom-3 w-6 h-6 rounded-full bg-white cursor-nwse-resize" style={{ border: `3px solid ${GREEN}` }} />
              </div>
            )}
            {guides.x && <div className="absolute top-0 bottom-0 left-1/2 w-px pointer-events-none" style={{ background: GREEN }} />}
            {guides.y && <div className="absolute left-0 right-0 top-1/2 h-px pointer-events-none" style={{ background: GREEN }} />}
          </div>
          {sel ? (
            <div className="flex flex-wrap items-center justify-center gap-3 bg-white border border-[#12121133] rounded-xl px-4 py-3">
              <b className="font-semibold">{LAYER_NAMES[sel]}</b>
              <button type="button" className={btn} onClick={() => scaleBy(sel, 1 / 1.1)}>Smaller</button>
              <button type="button" className={btn} onClick={() => scaleBy(sel, 1.1)}>Larger</button>
              <button type="button" className={btn} disabled={!m} onClick={() => resetLayer(sel)}>Reset position</button>
              <button type="button" className={btn} onClick={() => setSel(null)}>Done</button>
            </div>
          ) : <p className="text-sm opacity-60">Nothing selected</p>}
          {warn.map(w => <p key={w} role="status" className="text-base max-w-md text-center">{w}</p>)}
          <p className="text-sm opacity-70 text-center">The same design is drawn at every size, so the post, story and print versions match.</p>
        </main>

        {/* right: words */}
        <aside className={`${pane === 'text' ? 'block' : 'hidden'} lg:block bg-white p-5 border-l border-[#12121122] lg:max-h-[calc(100vh-9rem)] lg:overflow-y-auto order-3 lg:order-none`}>
          <h2 className="text-xl font-semibold mb-4">Text</h2>
          {words}
        </aside>
        <section className={`${pane === 'size' ? 'block' : 'hidden'} lg:hidden bg-white p-5 order-4`}><h2 className="text-xl font-semibold mb-4">Size</h2>{sizePicker}</section>
      </div>

      {/* finish bar */}
      <div className={`${pane === 'finish' ? 'block' : 'hidden'} lg:block bg-white border-t border-[#12121133] px-4 lg:px-6 py-5`}>
        <p className="text-lg font-semibold mb-3">Finished?</p>
        {finish}
      </div>

      {/* mobile bottom bar */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-20 grid grid-cols-4 bg-white border-t border-[#12121133]" aria-label="Poster maker sections">
        {mobTabs.map(([k, l]) => <button key={k} type="button" onClick={() => setPane(k)} aria-pressed={pane === k} className={`pp min-h-14 text-base ${pane === k ? 'font-bold text-[#173d1c]' : ''}`}>{l}</button>)}
      </nav>

      <section className="px-4 lg:px-6 py-8 pb-24 space-y-4">
        <h2 className="text-3xl font-light">Published posters</h2>
        <p className="text-base opacity-90">The newest few take turns in the slot (up to 6). Hide one to take it off the home page without losing it.</p>
        {pubs.length === 0 && <p className="text-base opacity-80">Nothing published yet.</p>}
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {pubs.map(p => (
            <li key={p.id} className="bg-white border border-[#12121122] rounded-xl p-3 flex gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.imageUrl} alt="" className="w-20 rounded" />
              <div className="space-y-2 text-base">
                <p className="text-lg">{p.title}</p>
                <p className="opacity-80">{p.showing ? 'On the home page' : p.active ? 'Expired' : 'Hidden'}{p.expiresAt ? ` · down ${new Date(p.expiresAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}` : ''}</p>
                <div className="flex gap-3">
                  <button type="button" className={btn} onClick={() => act(p.active ? 'hide' : 'show', p.id)}>{p.active ? 'Hide' : 'Show'}</button>
                  <button type="button" className={btn} onClick={() => { if (confirm(`Delete "${p.title}" for good?`)) act('remove', p.id) }}>Delete</button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      </section>

      {ig.open && (
        <div role="dialog" aria-modal="true" aria-label="Publish to Instagram" className="fixed inset-0 z-30 bg-black/50 flex items-center justify-center p-4">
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
