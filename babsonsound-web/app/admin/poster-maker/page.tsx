'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/contexts/AuthContext'
import { api, apiGet } from '@/lib/auth'
import { uploadImage } from '@/lib/image'
import { canvasJpeg, EFFECT_PRESETS, MAX_INFO, renderPoster, SIZES, type Colorway, type Layout, type Look, type PosterSpec, type Tint } from '@/lib/posterMaker'

interface Pub { id: string; title: string; imageUrl: string; ar: number; createdAt: number; expiresAt: number; active: boolean; showing: boolean }
const START: PosterSpec = {
  look: 'sound', format: 'post', colorway: 'dark', layout: 'stack', kicker: 'Babson Sound presents', title: 'Open\nMic Night', subtitle: 'Come play, read or just listen',
  body: '', info: [{ label: 'When', value: 'Thu, Dec 11' }, { label: 'Time', value: '7 pm' }, { label: 'Where', value: 'Reynolds Campus Center' }], cta: { text: '', sub: '' },
  trainingLine: false, photo: null, tint: 'green', strength: 0.9, corners: { date: '', time: '', bottomLeft: '', bottomRight: '' }, effects: EFFECT_PRESETS.none,
}
const pick = <T extends string>(v: T, set: (v: T) => void, opts: [T, string][]) => (
  <div className="flex flex-wrap gap-2">{opts.map(([k, l]) => (
    <button key={k} type="button" onClick={() => set(k)} aria-pressed={v === k} className={`px-3 h-9 rounded-lg border ${v === k ? 'bg-white text-[#0f5233] border-white' : 'border-white/50'}`}>{l}</button>
  ))}</div>
)
const field = 'w-full rounded-lg px-3 py-2 text-base bg-black/30 text-white'

// Poster maker: E-board and Admins make an on-brand poster and publish it to the top left shelf of everyone's home page.
export default function PosterMakerPage() {
  const { user, isDirector, loading } = useAuth()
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

  useEffect(() => { if (!loading && (!user || !isDirector)) router.replace(user ? '/host' : '/') }, [loading, user, isDirector, router])
  const loadPubs = useCallback(() => { apiGet<{ posters: Pub[] }>('/api/admin/posters').then(r => setPubs(r.posters)).catch(e => setErr(e instanceof Error ? e.message : 'Could not load posters.')) }, [])
  useEffect(() => { if (user && isDirector) queueMicrotask(loadPubs) }, [user, isDirector, loadPubs])
  useEffect(() => {
    if (!cv.current || !isDirector) return
    const t = setTimeout(() => { renderPoster(cv.current!, sp).then(r => setWarn(r.warnings)).catch(() => setWarn(['The poster could not be drawn.'])) }, 120)
    return () => clearTimeout(t)
  }, [sp, isDirector])

  const onPhoto = async (f: File | undefined) => { if (!f) return set('photo', null); try { set('photo', await createImageBitmap(f)) } catch { setErr('That picture could not be read. Try a JPEG or PNG.') } }
  const setInfo = (i: number, k: 'label' | 'value', v: string) => setSp(s => ({ ...s, info: s.info.map((x, j) => (j === i ? { ...x, [k]: v } : x)) }))

  async function download() {
    if (!cv.current) return
    const b = await canvasJpeg(cv.current, 0.92), a = document.createElement('a')
    a.href = URL.createObjectURL(b); a.download = `${(name || sp.title || 'poster').replace(/\W+/g, '-')}.jpg`; a.click()
  }
  async function publish() {
    if (!cv.current) return
    setBusy(true); setErr(''); setMsg('')
    try {
      const blob = await canvasJpeg(cv.current, 0.9)
      const up = await uploadImage(new File([blob], 'poster.jpg', { type: 'image/jpeg' }), 'slot')
      const size = SIZES[sp.format]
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
  return (
    <div className="px-5 lg:px-8 py-8 space-y-8">
      <h1 className="text-4xl font-light">Poster maker</h1>
      <p className="text-base opacity-90">Make a Babson Sound poster and publish it to the top left shelf of everyone&apos;s home page. The title is always the biggest thing, and there are at most {MAX_INFO} detail boxes.</p>
      {err && <p role="alert" className="text-base">{err}</p>}
      {msg && <p role="status" className="text-base">{msg}</p>}
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,420px)]">
        <div className="space-y-5">
          <div className="ops-card p-4 space-y-3">
            <p className="text-lg">Look</p>{pick<Look>(sp.look, v => set('look', v), [['sound', 'Sound'], ['radio', 'Radio'], ['studio', 'Studio']])}
            <p className="text-lg">Colors</p>{pick<Colorway>(sp.colorway, v => set('colorway', v), [['dark', 'Dark'], ['white', 'White'], ['mono', 'Black and white']])}
            <p className="text-lg">Layout</p>{pick<Layout>(sp.layout, v => set('layout', v), [['stack', 'Stack'], ['centered', 'Centered'], ['bottom', 'Title low'], ['corners', 'Corners']])}
            <p className="text-lg">Shape</p>{pick(sp.format, v => set('format', v), [['post', 'Post'], ['story', 'Story']])}
          </div>
          <div className="ops-card p-4 space-y-3">
            <label className="block">Small line above the title<input className={field} maxLength={60} value={sp.kicker} onChange={e => set('kicker', e.target.value)} /></label>
            <label className="block">Title (four words or fewer; a new line is fine)<textarea className={field} rows={2} maxLength={60} value={sp.title} onChange={e => set('title', e.target.value)} /></label>
            <label className="block">What it is<input className={field} maxLength={80} value={sp.subtitle} onChange={e => set('subtitle', e.target.value)} /></label>
            <label className="block">More words (160 characters at most)<textarea className={field} rows={2} maxLength={160} value={sp.body} onChange={e => set('body', e.target.value)} /></label>
            {sp.layout === 'corners' ? (
              <div className="grid grid-cols-2 gap-3">
                <label>Date (top right)<input className={field} maxLength={30} value={sp.corners.date} onChange={e => set('corners', { ...sp.corners, date: e.target.value })} /></label>
                <label>Time (top right)<input className={field} maxLength={30} value={sp.corners.time} onChange={e => set('corners', { ...sp.corners, time: e.target.value })} /></label>
                <label>Bottom left<input className={field} maxLength={40} value={sp.corners.bottomLeft} onChange={e => set('corners', { ...sp.corners, bottomLeft: e.target.value })} /></label>
                <label>Bottom right<input className={field} maxLength={40} value={sp.corners.bottomRight} onChange={e => set('corners', { ...sp.corners, bottomRight: e.target.value })} /></label>
              </div>
            ) : (
              <div className="space-y-2">
                <p className="text-lg">Detail boxes (up to {MAX_INFO})</p>
                {sp.info.map((b, i) => (
                  <div key={i} className="grid grid-cols-[1fr_2fr_auto] gap-2">
                    <input aria-label={`Box ${i + 1} title`} className={field} placeholder="When" maxLength={16} value={b.label} onChange={e => setInfo(i, 'label', e.target.value)} />
                    <input aria-label={`Box ${i + 1} text`} className={field} placeholder="Thu, Dec 11" maxLength={40} value={b.value} onChange={e => setInfo(i, 'value', e.target.value)} />
                    <button type="button" className="px-3 rounded-lg border border-white/50" onClick={() => set('info', sp.info.filter((_, j) => j !== i))}>Remove</button>
                  </div>
                ))}
                {sp.info.length < MAX_INFO && <button type="button" className="px-4 h-10 rounded-lg border border-white/60" onClick={() => set('info', [...sp.info, { label: '', value: '' }])}>Add a box</button>}
                <div className="grid grid-cols-2 gap-3">
                  <label>Button line<input className={field} maxLength={30} value={sp.cta.text} onChange={e => set('cta', { ...sp.cta, text: e.target.value })} /></label>
                  <label>Under the button<input className={field} maxLength={40} value={sp.cta.sub} onChange={e => set('cta', { ...sp.cta, sub: e.target.value })} /></label>
                </div>
              </div>
            )}
            <label className="flex items-center gap-2"><input type="checkbox" checked={sp.trainingLine} onChange={e => set('trainingLine', e.target.checked)} /> Add the training line (required for studio nights and public events with equipment)</label>
          </div>
          <div className="ops-card p-4 space-y-3">
            <label className="block">Photo behind everything (optional)<input type="file" accept="image/*" onChange={e => onPhoto(e.target.files?.[0])} /></label>
            {sp.photo && <>
              <p className="text-lg">Tint</p>{pick<Tint>(sp.tint, v => set('tint', v), [['green', 'Green'], ['dark-green', 'Dark green'], ['black', 'Black'], ['neon', 'Neon'], ['mono', 'Mono'], ['none', 'None']])}
              <label className="block">Tint strength<input type="range" min={0} max={1} step={0.05} value={sp.strength} onChange={e => set('strength', Number(e.target.value))} /></label>
              <button type="button" className="px-4 h-10 rounded-lg border border-white/60" onClick={() => set('photo', null)}>Remove the photo</button>
            </>}
            <p className="text-lg">Rough look (less refined, like a screenshot or photocopy)</p>
            {pick(Object.entries(EFFECT_PRESETS).find(([, v]) => v === sp.effects)?.[0] ?? 'custom', k => k !== 'custom' && set('effects', EFFECT_PRESETS[k]), [['none', 'Clean'], ['rough', 'Rough'], ['screenshot', 'Screenshot'], ['photocopy', 'Photocopy']])}
          </div>
        </div>
        <div className="space-y-4 lg:sticky lg:top-4 self-start">
          <canvas ref={cv} className="w-full h-auto rounded-lg bg-black/40" aria-label="Poster preview" />
          {warn.map(w => <p key={w} role="status" className="text-base">{w}</p>)}
          <div className="ops-card p-4 space-y-3">
            <label className="block">Name (so you can find it later)<input className={field} maxLength={80} value={name} onChange={e => setName(e.target.value)} placeholder={sp.title.replace(/\n/g, ' ')} /></label>
            <label className="block">Take it down on (optional)<input type="date" className={field} value={until} onChange={e => setUntil(e.target.value)} /></label>
            <div className="flex flex-wrap gap-3">
              <button type="button" disabled={busy} onClick={publish} className="px-4 h-10 rounded-lg bg-white text-[#0f5233] disabled:opacity-40">{busy ? 'Publishing…' : 'Publish to home page'}</button>
              <button type="button" onClick={download} className="px-4 h-10 rounded-lg border border-white/60">Download</button>
            </div>
          </div>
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
