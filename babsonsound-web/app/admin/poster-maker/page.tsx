'use client'

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/contexts/AuthContext'
import { api, apiGet } from '@/lib/auth'
import { uploadImage } from '@/lib/image'
import {
  canvasJpeg, canvasPng, EFFECT_PRESETS, MAX_INFO, pdfFromCanvas, renderPoster, sizeOf, TEXTURES,
  type BlockType, type Colorway, type Format, type Layout, type Look, type PosterSpec, type Tint,
} from '@/lib/posterMaker'

interface Pub { id: string; title: string; imageUrl: string; ar: number; createdAt: number; expiresAt: number; active: boolean; showing: boolean }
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
}
const field = 'w-full rounded-lg px-3 py-2 text-base bg-black/30 text-white'
const btn = 'px-4 h-10 rounded-lg border border-white/60'
function Pick<T extends string>({ v, set, opts }: { v: T; set: (v: T) => void; opts: [T, string][] }) {
  return <div className="flex flex-wrap gap-2">{opts.map(([k, l]) => (
    <button key={k} type="button" onClick={() => set(k)} aria-pressed={v === k} className={`px-3 h-9 rounded-lg border ${v === k ? 'bg-white text-[#0f5233] border-white' : 'border-white/50'}`}>{l}</button>
  ))}</div>
}
const Card = ({ title, children }: { title?: string; children: ReactNode }) => <div className="ops-card p-4 space-y-3">{title && <p className="text-lg">{title}</p>}{children}</div>
const TINTS: [Tint, string][] = [['green', 'Green'], ['dark-green', 'Dark green'], ['black', 'Black'], ['neon', 'Neon'], ['mono', 'Mono'], ['none', 'None']]

// Poster maker: E-board and Admins make an on-brand poster (the full poster kit) and publish it to the top left shelf of everyone's home page.
export default function PosterMakerPage() {
  const { user, isDirector: isDir, isArts, loading } = useAuth()
  const isDirector = isDir || isArts // E-board, BabsonARTS and Admins
  const router = useRouter()
  const [sp, setSp] = useState<PosterSpec>(START)
  const [warn, setWarn] = useState<string[]>([])
  const [name, setName] = useState('')
  const [until, setUntil] = useState('')
  const [pubs, setPubs] = useState<Pub[]>([])
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')
  const cv = useRef<HTMLCanvasElement>(null)
  const set = <K extends keyof PosterSpec>(k: K, v: PosterSpec[K]) => setSp(s => ({ ...s, [k]: v }))
  const setBlock = (p: Partial<PosterSpec['block']>) => setSp(s => ({ ...s, block: { ...s.block, ...p } }))
  const radio = sp.look === 'radio', studio = sp.look === 'studio'

  useEffect(() => { if (!loading && (!user || !isDirector)) router.replace(user ? '/host' : '/') }, [loading, user, isDirector, router])
  const loadPubs = useCallback(() => { apiGet<{ posters: Pub[] }>('/api/admin/posters').then(r => setPubs(r.posters)).catch(e => setErr(e instanceof Error ? e.message : 'Could not load posters.')) }, [])
  useEffect(() => { if (user && isDirector) queueMicrotask(loadPubs) }, [user, isDirector, loadPubs])
  useEffect(() => {
    if (!cv.current || !isDirector) return
    const t = setTimeout(() => { renderPoster(cv.current!, sp).then(r => setWarn(r.warnings)).catch(() => setWarn(['The poster could not be drawn.'])) }, 150)
    return () => clearTimeout(t)
  }, [sp, isDirector])

  const onPhoto = async (f: File | undefined, key: 'photo' | 'card') => { if (!f) return set(key, null); try { set(key, await createImageBitmap(f)) } catch { setErr('That picture could not be read. Try a JPEG or PNG.') } }
  const arr = <T,>(a: T[], i: number, v: Partial<T>) => a.map((x, j) => (j === i ? { ...x, ...v } : x))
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

  if (loading || !isDirector) return null
  const b = sp.block
  return (
    <div className="px-5 lg:px-8 py-8 space-y-8">
      <h1 className="text-4xl font-light">Poster maker</h1>
      <p className="text-base opacity-90">Make a Babson Sound poster and publish it to the top left shelf of everyone&apos;s home page, or download it for Instagram or print. The title is always the biggest thing, and there are at most {MAX_INFO} detail boxes.</p>
      {err && <p role="alert" className="text-base">{err}</p>}
      {msg && <p role="status" className="text-base">{msg}</p>}
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,420px)]">
        <div className="space-y-5">
          <Card>
            <p className="text-lg">Look</p><Pick<Look> v={sp.look} set={v => set('look', v)} opts={[['sound', 'Sound (the club)'], ['radio', 'Radio (the station)'], ['studio', 'Studio (the gear)']]} />
            <p className="text-lg">Colors</p><Pick<Colorway> v={sp.colorway} set={v => set('colorway', v)} opts={[['dark', 'Dark'], ['white', 'White'], ['mono', 'Black and white']]} />
            <p className="text-lg">Layout</p><Pick<Layout> v={sp.layout} set={v => set('layout', v)} opts={[['stack', 'Stack'], ['centered', 'Centered'], ['bottom', 'Title low'], ['corners', 'Corners']]} />
            <p className="text-lg">Size</p><Pick<Format> v={sp.format} set={v => set('format', v)} opts={[['post', 'Post (4:5)'], ['story', 'Story (9:16)'], ['print', 'Print (8.5 x 11)']]} />
            <label className="flex items-center gap-2"><input type="checkbox" checked={sp.tilt} onChange={e => set('tilt', e.target.checked)} /> Tilt cards, bands and stickers a little</label>
            {!radio && !studio ? null : <label className="flex items-center gap-2"><input type="checkbox" checked={sp.beaver} onChange={e => set('beaver', e.target.checked)} /> Beaver sticker over the title</label>}
            {radio && <label className="flex items-center gap-2"><input type="checkbox" checked={sp.eq} onChange={e => set('eq', e.target.checked)} /> Level meter along the bottom</label>}
          </Card>
          <Card>
            <label className="block">Small line above the title<input className={field} maxLength={60} value={sp.kicker} onChange={e => set('kicker', e.target.value)} /></label>
            <label className="block">Title (four words or fewer; a new line is fine)<textarea className={field} rows={2} maxLength={60} value={sp.title} onChange={e => set('title', e.target.value)} /></label>
            <label className="block">What it is<input className={field} maxLength={80} value={sp.subtitle} onChange={e => set('subtitle', e.target.value)} /></label>
            {sp.layout !== 'corners' && <label className="block">More words (160 characters at most)<textarea className={field} rows={2} maxLength={160} value={sp.body} onChange={e => set('body', e.target.value)} /></label>}
            {sp.layout === 'corners' ? (
              <div className="grid grid-cols-2 gap-3">
                <label>Date (top right)<input className={field} maxLength={30} value={sp.corners.date} onChange={e => set('corners', { ...sp.corners, date: e.target.value })} /></label>
                <label>Time (top right)<input className={field} maxLength={30} value={sp.corners.time} onChange={e => set('corners', { ...sp.corners, time: e.target.value })} /></label>
                <label>Bottom left<input className={field} maxLength={40} value={sp.corners.bottomLeft} onChange={e => set('corners', { ...sp.corners, bottomLeft: e.target.value })} /></label>
                <label>Bottom right<input className={field} maxLength={40} value={sp.corners.bottomRight} onChange={e => set('corners', { ...sp.corners, bottomRight: e.target.value })} /></label>
              </div>
            ) : (
              <>
                <p className="text-lg">Boxes</p>
                <Pick<BlockType> v={b.type} set={v => setBlock({ type: v })} opts={[['none', 'None'], ['info', 'Details'], ['list', 'List'], ['steps', 'Steps'], ['roles', 'Roles']]} />
                {b.type === 'info' && <>
                  {b.info.map((x, i) => (
                    <div key={i} className="grid grid-cols-[1fr_2fr_auto] gap-2">
                      <input aria-label={`Box ${i + 1} title`} className={field} placeholder="When" maxLength={16} value={x.label} onChange={e => setBlock({ info: arr(b.info, i, { label: e.target.value }) })} />
                      <input aria-label={`Box ${i + 1} text`} className={field} placeholder="Thu, Dec 11" maxLength={40} value={x.value} onChange={e => setBlock({ info: arr(b.info, i, { value: e.target.value }) })} />
                      <button type="button" className="px-3 rounded-lg border border-white/50" onClick={() => setBlock({ info: b.info.filter((_, j) => j !== i) })}>Remove</button>
                    </div>
                  ))}
                  {b.info.length < MAX_INFO && <button type="button" className={btn} onClick={() => setBlock({ info: [...b.info, { label: '', value: '' }] })}>Add a box</button>}
                </>}
                {b.type === 'list' && <>
                  {b.list.map((x, i) => (
                    <div key={i} className="grid grid-cols-[1fr_auto] gap-2">
                      <input aria-label={`Card ${i + 1}`} className={field} maxLength={40} value={x} onChange={e => setBlock({ list: b.list.map((y, j) => (j === i ? e.target.value : y)) })} />
                      <button type="button" className="px-3 rounded-lg border border-white/50" onClick={() => setBlock({ list: b.list.filter((_, j) => j !== i) })}>Remove</button>
                    </div>
                  ))}
                  {b.list.length < 6 && <button type="button" className={btn} onClick={() => setBlock({ list: [...b.list, ''] })}>Add a card (2 to 6)</button>}
                </>}
                {b.type === 'steps' && <>
                  {b.steps.map((x, i) => (
                    <div key={i} className="grid grid-cols-[1fr_2fr_auto] gap-2">
                      <input aria-label={`Step ${i + 1} title`} className={field} placeholder="Get trained" maxLength={20} value={x.title} onChange={e => setBlock({ steps: arr(b.steps, i, { title: e.target.value }) })} />
                      <input aria-label={`Step ${i + 1} text`} className={field} placeholder="A short line (optional)" maxLength={60} value={x.text} onChange={e => setBlock({ steps: arr(b.steps, i, { text: e.target.value }) })} />
                      <button type="button" className="px-3 rounded-lg border border-white/50" onClick={() => setBlock({ steps: b.steps.filter((_, j) => j !== i) })}>Remove</button>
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
                      <button type="button" className="px-3 rounded-lg border border-white/50" onClick={() => setBlock({ roles: b.roles.filter((_, j) => j !== i) })}>Remove</button>
                    </div>
                  ))}
                  {b.roles.length < 4 && <button type="button" className={btn} onClick={() => setBlock({ roles: [...b.roles, { name: '', text: '' }] })}>Add a role (2 to 4)</button>}
                </>}
                <div className="grid grid-cols-2 gap-3">
                  <label>Button line<input className={field} maxLength={30} value={sp.cta.text} onChange={e => set('cta', { ...sp.cta, text: e.target.value })} /></label>
                  <label>Under the button<input className={field} maxLength={40} value={sp.cta.sub} onChange={e => set('cta', { ...sp.cta, sub: e.target.value })} /></label>
                </div>
              </>
            )}
            <label className="flex items-center gap-2"><input type="checkbox" checked={sp.trainingLine} onChange={e => set('trainingLine', e.target.checked)} /> Add the training line (required for studio nights and any public event with equipment)</label>
          </Card>
          {studio && sp.layout !== 'corners' && (
            <Card title="Studio screen">
              <label className="flex items-center gap-2"><input type="checkbox" checked={sp.lcd.on} onChange={e => set('lcd', { ...sp.lcd, on: e.target.checked })} /> Show the screen</label>
              {sp.lcd.on && <div className="grid grid-cols-2 gap-3">
                <label>Big word<input className={field} maxLength={14} value={sp.lcd.big} onChange={e => set('lcd', { ...sp.lcd, big: e.target.value })} /></label>
                <label className="flex items-end gap-2 pb-2"><input type="checkbox" checked={sp.lcd.bigLive} onChange={e => set('lcd', { ...sp.lcd, bigLive: e.target.checked })} /> Big word in live red</label>
                <label>Top left<input className={field} maxLength={30} value={sp.lcd.topLeft} onChange={e => set('lcd', { ...sp.lcd, topLeft: e.target.value })} /></label>
                <label>Top right<input className={field} maxLength={30} value={sp.lcd.topRight} onChange={e => set('lcd', { ...sp.lcd, topRight: e.target.value })} /></label>
                <label>Bottom left<input className={field} maxLength={30} value={sp.lcd.bottomLeft} onChange={e => set('lcd', { ...sp.lcd, bottomLeft: e.target.value })} /></label>
                <label>Bottom right<input className={field} maxLength={30} value={sp.lcd.bottomRight} onChange={e => set('lcd', { ...sp.lcd, bottomRight: e.target.value })} /></label>
                <label>Side label<input className={field} maxLength={24} value={sp.lcd.sideLabel} onChange={e => set('lcd', { ...sp.lcd, sideLabel: e.target.value })} /></label>
                <label>Side number (empty hides it)<input className={field} maxLength={12} value={sp.lcd.sideValue} onChange={e => set('lcd', { ...sp.lcd, sideValue: e.target.value })} /></label>
              </div>}
            </Card>
          )}
          <Card title="Background and photos">
            {!sp.photo && <><p>Texture</p><Pick v={sp.texture} set={v => set('texture', v)} opts={TEXTURES} /></>}
            <label className="block">Photo behind everything (optional)<input type="file" accept="image/*" onChange={e => onPhoto(e.target.files?.[0], 'photo')} /></label>
            {sp.photo && <>
              <p>Tint</p><Pick<Tint> v={sp.tint} set={v => set('tint', v)} opts={TINTS} />
              <label className="block">Tint strength<input type="range" min={0} max={1} step={0.05} value={sp.strength} onChange={e => set('strength', Number(e.target.value))} /></label>
              <button type="button" className={btn} onClick={() => set('photo', null)}>Remove the photo</button>
            </>}
            {sp.layout !== 'corners' && <>
              <label className="block">Framed photo card in the middle (optional)<input type="file" accept="image/*" onChange={e => onPhoto(e.target.files?.[0], 'card')} /></label>
              {sp.card && <>
                <Pick<Tint> v={sp.cardTint} set={v => set('cardTint', v)} opts={[['none', 'None'], ...TINTS.filter(t => t[0] !== 'none')]} />
                <label className="block">Tint strength<input type="range" min={0} max={1} step={0.05} value={sp.cardStrength} onChange={e => set('cardStrength', Number(e.target.value))} /></label>
                <button type="button" className={btn} onClick={() => set('card', null)}>Remove the card photo</button>
              </>}
            </>}
          </Card>
          <Card title="Rough look (less refined, like a screenshot or photocopy)">
            <Pick v={Object.entries(EFFECT_PRESETS).find(([, v]) => v === sp.effects)?.[0] ?? 'custom'} set={k => k !== 'custom' && set('effects', EFFECT_PRESETS[k])} opts={[['none', 'Clean'], ['rough', 'Rough'], ['screenshot', 'Screenshot'], ['photocopy', 'Photocopy'], ['custom', 'Custom']]} />
            {(['blur', 'compress', 'noise'] as const).map(k => (
              <label key={k} className="block capitalize">{k}<input type="range" min={0} max={1} step={0.05} value={sp.effects[k]} onChange={e => set('effects', { ...sp.effects, [k]: Number(e.target.value) })} /></label>
            ))}
          </Card>
          {sp.format === 'print' && (
            <Card title="QR code (print only)">
              <label className="block">Where it goes (blank: {sp.look === 'sound' ? 'belong.babson.edu/bcr' : 'babsonradio.com'})<input className={field} maxLength={200} placeholder="https://" value={sp.qrUrl} onChange={e => set('qrUrl', e.target.value)} /></label>
              <label className="block">Words beside it (blank: {sp.look === 'sound' ? 'Scan to join' : 'Scan to listen'})<input className={field} maxLength={40} value={sp.qrLabel} onChange={e => set('qrLabel', e.target.value)} /></label>
            </Card>
          )}
        </div>
        <div className="space-y-4 lg:sticky lg:top-4 self-start">
          <canvas ref={cv} className="w-full h-auto rounded-lg bg-black/40" aria-label="Poster preview" />
          {warn.map(w => <p key={w} role="status" className="text-base">{w}</p>)}
          <Card>
            <label className="block">Name (so you can find it later)<input className={field} maxLength={80} value={name} onChange={e => setName(e.target.value)} placeholder={sp.title.replace(/\n/g, ' ')} /></label>
            <label className="block">Take it down on (optional)<input type="date" className={field} value={until} onChange={e => setUntil(e.target.value)} /></label>
            <div className="flex flex-wrap gap-3">
              <button type="button" disabled={busy} onClick={publish} className="px-4 h-10 rounded-lg bg-white text-[#0f5233] disabled:opacity-40">{busy ? 'Publishing…' : 'Publish to home page'}</button>
              <button type="button" onClick={async () => cv.current && save(await canvasPng(cv.current), 'png')} className={btn}>Download picture</button>
              {sp.format === 'print' && <button type="button" onClick={async () => cv.current && save(await pdfFromCanvas(cv.current), 'pdf')} className={btn}>Download PDF</button>}
            </div>
          </Card>
        </div>
      </div>
      <section className="space-y-3">
        <h2 className="text-3xl font-light">Published posters</h2>
        <p className="text-base opacity-90">The newest few take turns in the slot (up to 6). Hide one to take it off the home page without losing it.</p>
        {pubs.length === 0 && <p className="text-base opacity-80">Nothing published yet.</p>}
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {pubs.map(p => (
            <li key={p.id} className="ops-card p-3 flex gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.imageUrl} alt="" className="w-20 rounded" />
              <div className="space-y-1 text-base">
                <p className="text-lg">{p.title}</p>
                <p className="opacity-80">{p.showing ? 'On the home page' : p.active ? 'Expired' : 'Hidden'}{p.expiresAt ? ` · down ${new Date(p.expiresAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}` : ''}</p>
                <div className="flex gap-2">
                  <button type="button" className="px-3 h-9 rounded-lg border border-white/60" onClick={() => act(p.active ? 'hide' : 'show', p.id)}>{p.active ? 'Hide' : 'Show'}</button>
                  <button type="button" className="px-3 h-9 rounded-lg border border-white/60" onClick={() => { if (confirm(`Delete "${p.title}" for good?`)) act('remove', p.id) }}>Delete</button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
