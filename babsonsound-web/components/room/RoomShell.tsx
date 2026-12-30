'use client'

import { fillZoom, stageZoom } from './stageFit'
import { PlantTint } from './PlantTint'
import './room.css'
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useAuth } from '@/contexts/AuthContext'
import { signOut } from '@/lib/auth'
import { LINKS, INSTAGRAM_URL } from '@/lib/links'
import { activeHref, linksFor, profileMenu , PROFILE_SETTINGS_HREF } from '@/lib/siteNav'
import { avatarHex } from '@/lib/profile'
import { useLiveBundle } from '@/lib/liveStore'
import { flipTheme } from '@/components/ThemeToggle'
import { bayBounds, roomLayout, sideRecords, type RoomLayout, type RoomPage } from './geometry'
import { click } from './sound'
import { toggleClub, useClub, useClubBeat } from './club'
import PulledCard from './PulledCard'
import { useFillLights } from './useFillLights'
import { SpotLight, SpotWall } from './ClubSpot'
import { PosterHandles, PosterLayer, PosterShop, OPEN_SHOP, useHoldToEdit } from './Posters'
import { usePosters } from '@/lib/posters'
import { DESK_TAB_EVENT } from '@/lib/deskTab'
import { enterFull } from '@/lib/fullView'

export interface RoomShow { id: string; slug: string; name: string; category?: string; artworkURL?: string; hostNames?: string[]; totalEpisodes?: number; description?: string }

/** What is in your hands: a show's record, or a blank sleeve (how to host a show). x and y are where it is held, in room pixels. */
export interface Pulled { key: string; show: RoomShow | null; bg: string; x: number; y: number }

interface RoomCtx { L: RoomLayout; pop: Pulled | null; take: (p: Pulled) => void; drop: () => void }
const Ctx = createContext<RoomCtx | null>(null)
export function useRoom(): RoomCtx { const v = useContext(Ctx); if (!v) throw new Error('RoomShell missing'); return v }

const WHITE = '#ece6d6'
const BEAVER = '/beaver.png'

/**
 * The listening room: the walnut wall unit with its side shelves, plants, lamp and base cabinet, the header along the top and the
 * footer plate on the cabinet. Pages put their own things on the centre shelves:
 * `wall` goes behind everything on the shelves (on the back wall), `children` stands on the shelves, `front` goes in front of the shelf edges.
 */
/**
 * The light maps are drawn for the page at its normal height. When a tall window makes the About room taller (`extra`), stretching the whole
 * map moved every edge of light onto the wrong place (a dark band across the cards, a glow halfway down them). So the map is cut in three:
 * the top and the bottom keep their size, and only the band that actually grows (the tall middle shelves) is stretched.
 */
function bands(L: ReturnType<typeof roomLayout>): { top: number; h: number; size: string; pos: string }[] {
  const H0 = L.H - L.extra, y0 = L.T + 246, y1 = L.T + 440, f = (y1 - y0 + L.extra) / (y1 - y0)
  return [
    { top: 0, h: y0, size: `${L.W}px ${H0}px`, pos: '0 0' },
    { top: y0, h: y1 - y0 + L.extra, size: `${L.W}px ${H0 * f}px`, pos: `0 ${-y0 * f}px` },
    { top: y1 + L.extra, h: H0 - y1, size: `${L.W}px ${H0}px`, pos: `0 ${-y1}px` },
  ]
}

export default function RoomShell({ page, shows, wall, children, front, clear }: { page: RoomPage; shows: RoomShow[]; wall?: ReactNode; children?: ReactNode; front?: ReactNode; clear?: { x: number; y: number } }) {
  // The one-screen page grows to fill a tall window (the room is as wide as the window allows, so the spare height becomes taller shelves, not bare wood).
  const [extra, setExtra] = useState(0)
  useEffect(() => {
    if (page !== 'about') return
    const fill = () => {
      const w = window.innerWidth, h = window.innerHeight
      setExtra(w < 700 ? 0 : Math.max(0, Math.min(600, Math.round(h / stageZoom(w, h) - roomLayout(page).H))))
    }
    fill(); window.addEventListener('resize', fill); return () => window.removeEventListener('resize', fill)
  }, [page])
  const L = useMemo(() => roomLayout(page, extra), [page, extra])
  const [pop, setPop] = useState<Pulled | null>(null)

  // Escape puts the record back.
  useEffect(() => {
    if (!pop) return
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setPop(null) }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [pop])

  const ctx = useMemo<RoomCtx>(() => ({
    L, pop,
    take: p => { click('switch'); setPop(cur => (cur && cur.key === p.key ? null : { ...p, x: Math.max(16, Math.min(L.W - 590, p.x)), y: Math.max(110, Math.min(L.H - 420, p.y)) })) },
    drop: () => { click('switch'); setPop(null) },
  }), [L, pop])

  const names = shows.map(s => s.name).join('\n')
  const recs = useMemo(() => sideRecords(L, names ? names.split('\n') : []), [L, names])
  const S = L.shell
  // club spot lights: a can beside each shelf plant's pot (see ClubSpot.tsx)
  const spot3 = { x: S.pothos3.x, y: S.pothos3.y, w: 200, src: '/room/pothos-small.webp', fx: S.pothos3.x + 38, fy: S.pothos3.y + 114, dir: 1, group: 'bs', color: 'var(--c1)', ...bayBounds(L, S.pothos3.x + 38, S.pothos3.y + 114) } as const
  const spot2 = S.pothos2 ? { x: S.pothos2.x, y: S.pothos2.y, w: 230, src: '/room/pothos-floor.webp', fx: S.pothos2.x + 185, fy: S.pothos2.y + 142, dir: -1, group: 'b3', color: 'var(--c2)', ...bayBounds(L, S.pothos2.x + 185, S.pothos2.y + 142) } as const : null
  const clubState = useClub()
  const evening = useEvening()
  // club lights only exist in the evening look: in the day look nothing blinks (Ryan, Dec 15)
  const lit = clubState.on && (evening || clubState.music) // a recorded Music show brings them by day too
  const club = { on: lit, style: lit ? clubState.style : undefined }
  const roomRef = useRef<HTMLDivElement>(null)
  // Club mode: the album cover is left out of the light maps. The hole is measured from the cover as it is really drawn (its tilt included), so it
  // matches exactly; below the record player's top edge it stops at the player's left side so the player itself keeps its light.
  const [holes, setHoles] = useState<{ x: number; y: number; w: number; h: number }[]>([])
  const clearX = clear?.x, clearY = clear?.y
  useEffect(() => {
    if (clearX === undefined || clearY === undefined) { setHoles([]); return }
    const measure = () => {
      const room = roomRef.current, cover = room?.querySelector('.lean2 .cover') as HTMLElement | null
      if (!room || !cover) return
      const rr = room.getBoundingClientRect(), cr = cover.getBoundingClientRect()
      const k = rr.width / L.W
      if (!k) return
      const x = (cr.left - rr.left) / k, y = (cr.top - rr.top) / k, w = cr.width / k, h = cr.height / k
      const top = Math.max(0, Math.min(h, clearY - y))
      const next = [{ x, y, w, h: top }, { x, y: y + top, w: Math.max(0, Math.min(w, clearX - x)), h: h - top }]
      setHoles(prev => prev.length === 2 && prev.every((p, i) => Math.abs(p.x - next[i].x) + Math.abs(p.y - next[i].y) + Math.abs(p.w - next[i].w) + Math.abs(p.h - next[i].h) < 0.5) ? prev : next)
    }
    measure()
    const ro = new ResizeObserver(measure)
    const room = roomRef.current
    if (room) ro.observe(room)
    window.addEventListener('resize', measure)
    // The cover lifts when pointed at: follow it, so the wall behind it is lit (the hole moves with the cover).
    let timer = 0
    const follow = () => { measure(); window.clearTimeout(timer); timer = window.setTimeout(measure, 320) }
    room?.addEventListener('transitionend', measure, true)
    room?.addEventListener('pointerover', follow)
    room?.addEventListener('pointerout', follow)
    return () => { ro.disconnect(); window.clearTimeout(timer); window.removeEventListener('resize', measure); room?.removeEventListener('transitionend', measure, true); room?.removeEventListener('pointerover', follow); room?.removeEventListener('pointerout', follow) }
  }, [clearX, clearY, L.W])
  const posters = usePosters(page)
  const [decorating, setDecorating] = useState(false)
  const [selPoster, setSelPoster] = useState<string | null>(null)
  useClubBeat(roomRef, club.on)
  const fills = useFillLights(roomRef, L.W)
  const startEditing = useCallback(() => { setDecorating(true); setSelPoster(null) }, [])
  useHoldToEdit(roomRef, decorating, startEditing)
  // Double-tap the beaver: club lights (an easter egg; see club.ts). Counted by hand so it works on phones and tablets too.
  const lastTap = useRef(0)
  const beaverTap = useCallback(() => {
    const t = Date.now()
    if (t - lastTap.current < 400) { lastTap.current = 0; click('clunk'); toggleClub() } else lastTap.current = t
  }, [])

  return (
    <Ctx.Provider value={ctx}>
      <Stage fit={L.compact ? L.H : undefined} fill={L.H}>
          <div ref={roomRef} className={`room m${L.mapKey}${club.on ? ' club' : ''}${decorating ? ' posting' : ''}`} style={{ width: L.W, height: L.H, ...club.style }}>

            {/* the wall unit: bays in perspective (the green is the room's painted wall) */}
            {L.bays.map((b, i) => (
              <div key={i} className="bay" style={{ left: b.x, top: b.y, width: b.w, height: b.h }}>
                <div className="face back" style={{ backgroundPosition: `${b.bx}px ${b.by}px` }} />
                <div className="face ce" style={{ clipPath: b.ceil }} />
                <div className="face fl" style={{ clipPath: b.floor, backgroundPosition: `0 0, ${b.bx}px 0` }} />
                <div className="face sd" style={{ clipPath: b.left }} />
                <div className="face sd" style={{ clipPath: b.right, transform: 'scaleX(-1)' }} />
              </div>
            ))}

            <PosterLayer store={posters} L={L} editing={decorating} />
            {wall}
            <div className="frame wh" onClick={beaverTap} style={{ left: S.frame.x, top: S.frame.y, width: 112, height: 142 }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <div className="mat"><img src={BEAVER} alt="The Babson Radio beaver" /></div>
            </div>

            {/* side shelves: records standing on end */}
            {recs.map((g, gi) => (
              <div key={gi} style={{ position: 'absolute', left: 0, top: 0, width: 0, height: 0 }}>
                {g.map(r => {
                  const show = r.show >= 0 ? shows[r.show] ?? null : null
                  return (
                    <button key={r.key} type="button" className={`rec${pop?.key === r.key ? ' gone' : ''}`}
                            aria-label={`${show ? show.name : 'Blank record'}: take it off the shelf`}
                            onClick={() => ctx.take({ key: r.key, show, bg: show ? r.bg : WHITE, x: r.pullX, y: r.pullY })}
                            style={{ left: r.x, top: r.y, width: r.w, height: r.h, background: r.bg, color: r.ink, transformOrigin: r.origin, '--tf': r.tf } as CSSProperties}>
                      <em>{r.text}</em>
                    </button>
                  )
                })}
              </div>
            ))}
            {S.pot3 && <div className="pot pot-blue" style={{ left: S.pot3.x, top: S.pot3.y, width: 112, height: 86, borderRadius: '4px 4px 36% 36% / 4px 4px 26% 26%' }}><span className="rim" /></div>}
            <div className="pot pot-terra" style={{ left: S.pot4.x, top: S.pot4.y, width: 96, height: 74, borderRadius: '4px 4px 36% 36% / 4px 4px 26% 26%' }}><span className="rim" /></div>
            {/* the poster shop: a tote bag sitting on the top right shelf */}
            <button type="button" className="tote" aria-label="Poster shop" title="Poster shop" onClick={() => window.dispatchEvent(new Event(OPEN_SHOP))}
                    style={{ left: L.pX(L.rxs + 24, 210), top: L.baseY(L.sideFy(0), 210) - 112 }}>
              <span className="th" /><span className="tb"><b>Poster</b><b>shop</b></span>
            </button>
            <Lamp x={S.lamp.x} y={S.lamp.y} />

            {children}

            {/* shelf fronts */}
            {L.planks.map((p, i) => <div key={i} className="plank" style={{ left: p.x, top: p.y, width: p.w, height: 26, backgroundPosition: `0 0, ${p.px}px 0` }} />)}
            {L.uprights.map((u, i) => <div key={i} className="upright" style={{ left: u.x, top: L.T, width: 24, height: u.h, backgroundPosition: `0 0, ${u.px}px 0` }} />)}
            {!L.compact && <span className="label-plate alu" style={{ zIndex: 21, left: S.label.x, top: S.label.y }}>{L.isLib ? 'All shows' : 'Featured shows'}</span>}
            {spot2 && <SpotWall {...spot2} />}

            {/* eslint-disable-next-line @next/next/no-img-element */}
            {S.pothos2 && <img className="plant" src="/room/pothos-floor.webp" alt="" style={{ left: S.pothos2.x, top: S.pothos2.y, width: 230 }} />}
            {S.pothos2 && <PlantTint src="/room/pothos-floor.webp" color="c2" dir={-1} group="b3" style={{ left: S.pothos2.x, top: S.pothos2.y, width: 230 }} />}
            {spot2 && <SpotLight {...spot2} />}
            <SpotWall {...spot3} />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="plant" src="/room/pothos-small.webp" alt="" style={{ left: S.pothos3.x, top: S.pothos3.y, width: 200 }} />
            <PlantTint src="/room/pothos-small.webp" color="c1" dir={1} group="bs" style={{ left: S.pothos3.x, top: S.pothos3.y, width: 200 }} />
            <SpotLight {...spot3} />
            {front}

            {/* base cabinet, the footer plate, the floor */}
            <div className="base wh" style={{ left: 0, right: 0, top: S.baseY, height: 190, backgroundPosition: '-100px -300px' }}>
              {[0, 1, 2, 3].map(i => <div key={i} className="door wv" style={{ backgroundPosition: `${-i * 260}px 0` }}><span className="pull" style={{ [i % 2 ? 'left' : 'right']: 12 }} /></div>)}
            </div>
            <span className="piclight alu" style={{ left: L.W / 2 - 320, top: S.picY, width: 640 }} />
            <FooterPlate y={S.plateY} x={L.W / 2} />
            <div className="kick" style={{ left: 0, right: 0, top: S.kickY }} />
            <div className="floorb" style={{ height: 60 }} />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="plant snake" src="/room/snake-stand.webp" alt="" style={{ left: S.snake.x, top: S.snake.y, width: S.snake.w }} />
            <PlantTint src="/room/snake-stand.webp" color="c3" style={{ left: S.snake.x, top: S.snake.y, width: S.snake.w }} />
            <span className="upfix" style={{ left: S.snake.x - 26, top: L.H - 50 }}><i /></span>

            {/* light: the day map multiplies the window light in; the evening map is the lamps (the strip, the lamp, the picture lights, the screens) */}
            <div className="lmap lm-day" style={{ top: 0, ...holeVars(holes) }}>
              {L.extra > 0
                ? bands(L).map((b, i) => <div key={i} style={{ top: b.top, height: b.h, bottom: 'auto', backgroundImage: `url(/room/lm/${L.mapKey}/day.png)`, backgroundSize: b.size, backgroundPosition: b.pos, backgroundRepeat: 'no-repeat' }} />)
                // eslint-disable-next-line @next/next/no-img-element
                : <img src={`/room/lm/${L.mapKey}/day.png`} alt="" />}
            </div>
            <div className="lmap lm-night" style={{ top: 0, ...holeVars(holes) }}>
              <div className="amb" />
              {([['l-strip', 'var(--lc)'], ['l-lamp', 'var(--lc)'], ['l-pic', 'var(--lc)'], ['l-disp', '#3ee695']] as const).map(([c, bg]) => L.extra > 0
                ? bands(L).map((b, i) => <div key={c + i} className={`lt ${c}`} style={{ background: bg, top: b.top, height: b.h, bottom: 'auto', WebkitMaskSize: b.size, maskSize: b.size, WebkitMaskPosition: b.pos, maskPosition: b.pos }} />)
                : <div key={c} className={`lt ${c}`} style={{ background: bg }} />)}
              {fills.map((f, i) => <div key={i} className="l-fill" style={{ left: f.x, top: f.y, width: f.w, height: f.h }} />)}
            </div>
            <div className="night-only">
              {L.leds.map((l, i) => <span key={i} className="emis strip-led" style={{ left: l.x, top: l.y, width: l.w }} />)}
            </div>
            <Uplight x={S.snake.x} y={S.snake.y} w={S.snake.w} h={S.snake.h} boards={L.planks.filter(p => p.x > L.W / 2).map(p => p.y)} />

            <RoomHeader />

            {decorating && <div className="phits"><PosterHandles store={posters} L={L} sel={selPoster} setSel={setSelPoster} /></div>}

            {/* a record taken off the shelf: click anywhere else to put it back */}
            {pop && <button type="button" className="catch" aria-label="Put the record back" onClick={ctx.drop} />}
            {pop && <PulledCard pop={pop} />}
          </div>
      </Stage>
      <PosterShop store={posters} edit={decorating} setEdit={setDecorating} setSel={setSelPoster} center={{ x: L.ex, y: L.T + 400 }} />
    </Ctx.Provider>
  )
}

/** The 1600 px room, zoomed to the window (CSS makes a first guess; this is exact and also covers browsers without the math functions). */
export function Stage({ children, fit, fill }: { children: ReactNode; fit?: number; fill?: number }) {
  const stage = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = stage.current
    if (!el) return
    // fit: a one-screen page (About, Members) also shrinks to the window's height, so the whole room shows without scrolling
    const fitIt = () => {
      const w = el.clientWidth
      if (w <= 0) return
      const z = fit ? stageZoom(w, window.innerHeight, fit) : fill ? fillZoom(w, window.innerHeight, fill) : stageZoom(w, window.innerHeight)
      // how much of the room is cut off at each side (room px): the header moves its buttons in by that much
      el.style.setProperty('--crop', `${z * 1600 > w ? Math.ceil((z * 1600 - w) / 2 / z) : 0}px`)
      el.style.setProperty('--rz', String(z))
      el.style.setProperty('--ml', z * 1600 > w ? `${(w / z - 1600) / 2}px` : 'auto')
      if (fit) el.style.height = `${Math.ceil(fit * z)}px` // the zoomed room's height (some browsers size the box from the unzoomed overflow)
    }
    fitIt()
    const ro = new ResizeObserver(fitIt)
    ro.observe(el)
    window.addEventListener('resize', fitIt)
    return () => { ro.disconnect(); window.removeEventListener('resize', fitIt) }
  }, [fit, fill])
  return <div className={`room-stage${fit ? ' fit' : ''}`} ref={stage}><div className="room-zoom">{children}</div></div>
}

/** Evening is the site's dark look. */
export function useEvening(): boolean {
  const [dark, setDark] = useState(false)
  useEffect(() => {
    const read = () => {
      const a = document.documentElement.getAttribute('data-theme')
      setDark(a === 'dark' || (a !== 'light' && window.matchMedia('(prefers-color-scheme: dark)').matches))
    }
    queueMicrotask(read)
    window.addEventListener('br:theme', read)
    return () => window.removeEventListener('br:theme', read)
  }, [])
  return dark
}

/** The desk lamp on the left shelf is the light switch: on is the room in the evening (the site's dark look). */
function Lamp({ x, y }: { x: number; y: number }) {
  const dark = useEvening()
  const label = dark ? 'Turn the lights up' : 'Dim the lights'
  return (
    <button type="button" className="lamp2" aria-label={label} title={label} style={{ left: x, top: y }}
            onClick={() => { click('switch'); flipTheme() }}>
      <span className="shade">
        {/* engraved into the shade: a sun by day, a moon in the evening, so the lamp reads as the lighting switch */}
        <svg className="lamp-ico" viewBox="0 0 24 24" aria-hidden="true">
          {dark
            ? <path d="M15.5 3.5a8.5 8.5 0 1 0 5 15.2A7 7 0 0 1 15.5 3.5z" />
            : <><circle cx="12" cy="12" r="4.2" /><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1" /></>}
        </svg>
      </span><span className="bulb" /><span className="stem" /><span className="foot" />
    </button>
  )
}

export function FooterPlate({ x = 0, y = 0, flow = false }: { x?: number; y?: number; flow?: boolean }) {
  return (
    <div className="baseplate alu" role="contentinfo" style={flow ? { position: 'relative', left: 'auto', top: 'auto', transform: 'none', width: 'auto', maxWidth: 980, margin: '0 auto' } : { left: x, top: y }}>
      <span className="screw" style={{ left: 6, top: 6 }} /><span className="screw" style={{ right: 6, top: 6, '--sr': '70deg' } as CSSProperties} />
      <span className="screw" style={{ left: 6, bottom: 6, '--sr': '110deg' } as CSSProperties} /><span className="screw" style={{ right: 6, bottom: 6 }} />
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'baseline', gap: '4px 12px', flexWrap: 'wrap' }}>
        <b style={{ fontSize: 20 }}>Babson Radio</b>
        <span style={{ fontSize: 14 }}>The first all-internet radio station in the United States, made by Babson students since 1998</span>
      </div>
      <nav aria-label="Footer">
        <Link href="/about">About us</Link>
        <Link href="/events">Events</Link>
        <a href={LINKS.join} target="_blank" rel="noopener noreferrer">Join Babson Sound</a>
        <Link href="/privacy">Privacy</Link>
        <Link href="/terms">Terms</Link>
        <Link href="/support">Support</Link>
        {INSTAGRAM_URL && <a href={INSTAGRAM_URL} target="_blank" rel="noopener noreferrer">Instagram</a>}
      </nav>
      <div style={{ marginTop: 6, fontSize: 13, fontWeight: 700 }}><a href="https://ryanedwardmediagroup.com" target="_blank" rel="noopener noreferrer">Designed by Ryan Edward Media Group</a></div>
    </div>
  )
}

/** The top of the wall unit: the name plate, the page labels in their holders, Host a show, Join Babson Sound and your profile. */
export function RoomHeader() {
  const { user, userDoc, isAdmin, isDirector, isArts, isBabson, isGuest } = useAuth()
  const pathname = usePathname()
  const [open, setOpen] = useState(false)
  const live = useLiveBundle({ shared: false, sections: user && isBabson ? ['host'] : [] })
  const hosting = !!user && isBabson && !isGuest && !!live.me?.host?.hosting
  const links = linksFor({ isGuest, hosting, arts: isArts }).map(l => (l.href === '/' ? { ...l, label: 'Home' } : l))
  const menu = profileMenu({ isStudent: isBabson, isGuest, staff: isAdmin || isDirector, staffHref: '/eboard', staffLabel: isAdmin ? 'Settings' : 'E-board' })
  const initials = (() => {
    const first = (userDoc?.firstName ?? userDoc?.displayName ?? user?.displayName ?? user?.email ?? 'U').trim()
    const last = (userDoc?.lastName ?? '').trim()
    return ((first[0] ?? 'U') + (last[0] ?? '')).toUpperCase()
  })()
  const color = avatarHex(typeof userDoc?.avatarColor === 'string' ? userDoc.avatarColor : undefined)
  useEffect(() => {
    if (!open) return
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [open])
  return (
    <header className="cornice" style={{ left: 0, right: 0 }}>
      <Link href="/" className="plaque alu" aria-label="Babson Radio, home">
        <span className="screw" style={{ left: 5, top: 5 }} /><span className="screw" style={{ left: 5, bottom: 5, '--sr': '100deg' } as CSSProperties} />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={BEAVER} alt="" />Babson Radio
      </Link>
      <nav aria-label="Pages" style={{ display: 'flex', gap: 12, marginLeft: 14 }}>
        {links.map(l => {
          const on = activeHref(pathname, l.href)
          return <Link key={l.href} href={l.href} className={`holder alu${on ? ' on' : ''}`} aria-current={on ? 'page' : undefined}><span>{l.label}</span></Link>
        })}
      </nav>
      <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 14, position: 'relative' }}>
        {isBabson && !isGuest && <Link href="/profile?host=1" className="holder alu"><span>Host a show</span></Link>}
        <a href={LINKS.join} target="_blank" rel="noopener noreferrer" className="holder alu"><span>Join Babson Sound</span></a>
        <button type="button" className="holder alu" aria-label="Full screen" title="Full screen (for a big screen, with a QR code to join)" style={{ border: 0, cursor: 'pointer' }} onClick={() => { click('switch'); enterFull() }}>
          <span style={{ minWidth: 40, padding: 0 }}><svg width="16" height="16" viewBox="0 0 24 24" aria-hidden fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" /></svg></span>
        </button>
        {user ? (
          <>
            <button type="button" className="avatar" style={{ '--c': color } as CSSProperties} aria-label="Profile menu" aria-expanded={open}
                    onClick={() => { click('switch'); setOpen(o => !o) }}>{initials}</button>
            {open && (
              <>
                <button type="button" aria-label="Close the menu" onClick={() => setOpen(false)} style={{ position: 'fixed', inset: 0, background: 'transparent', border: 0, cursor: 'default', zIndex: 39 }} />
                <div className="pmenu" role="menu">
                  {menu.map(m => <Link key={m.href} href={m.href} role="menuitem" onClick={() => { setOpen(false); if (m.href === PROFILE_SETTINGS_HREF) window.dispatchEvent(new CustomEvent(DESK_TAB_EVENT, { detail: 'account' })) }}>{m.label}</Link>)}
                  <hr />
                  <button type="button" role="menuitem" onClick={() => { setOpen(false); void signOut() }}>Log Out</button>
                </div>
              </>
            )}
          </>
        ) : (
          <Link href="/auth" className="holder alu signin"><span>Sign in</span></Link>
        )}
      </div>
    </header>
  )
}

/** A rectangle of the room the light maps leave alone in club mode (the album cover keeps its true colors). */
function holeVars(c?: { x: number; y: number; w: number; h: number }[]): CSSProperties {
  const o: Record<string, string> = {}
  ;(c ?? []).slice(0, 2).forEach((r, i) => { const k = i ? '2' : ''; o[`--hx${k}`] = `${r.x}px`; o[`--hy${k}`] = `${r.y}px`; o[`--hw${k}`] = `${r.w}px`; o[`--hh${k}`] = `${r.h}px` })
  return o as CSSProperties
}

/** The snake plant's floor uplight: always a small black can by the stand; in the evening it lights the leaves from below and throws their shadow up the wall (album colors in club mode). */
function Uplight({ x, y, w, h, boards }: { x: number; y: number; w: number; h: number; boards: number[] }) {
  // The shelf boards stand between the floor light and the wall: just above each board's top edge the wall is in its shadow (a soft dark band).
  const top = y - Math.round(260 * h / 845), ch = Math.round(980 * h / 845)
  const stops = boards.filter(b => b > top && b < top + ch).sort((a, b) => a - b).flatMap(b => {
    const r = b - top
    return [`#000 ${Math.max(0, r - 90)}px`, `rgba(0,0,0,.25) ${Math.max(0, r - 12)}px`, `rgba(0,0,0,.25) ${r}px`, `#000 ${r + 26}px`]
  })
  const shade = stops.length ? { WebkitMaskImage: `linear-gradient(180deg, ${stops.join(', ')})`, maskImage: `linear-gradient(180deg, ${stops.join(', ')})` } : {}
  return (
    <>
      <div className="uplit night-only">
        <span className="up-cone" style={{ ...shade, left: x - Math.round(120 * w / 236), top: y - Math.round(260 * h / 845), width: Math.round(520 * w / 236), height: Math.round(980 * h / 845) }} />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="up-shadow" src="/room/snake-stand.webp" alt="" style={{ left: x, top: y, width: w }} />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="up-plant" src="/room/snake-stand.webp" alt="" style={{ left: x, top: y, width: w }} />
        <span className="up-glow" style={{ left: x, top: y, width: w, height: h }} />
        <span className="up-lens" style={{ left: x - 16, top: y + h - 46 }} />
      </div>
    </>
  )
}
