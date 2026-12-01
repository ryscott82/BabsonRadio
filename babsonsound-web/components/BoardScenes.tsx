'use client'

import { useEffect, useMemo, useState } from 'react'
import { boardScenes, listenersShown, minutesLeft, scanUrl, voteBars, type BoardData, type Scene } from '@/lib/displays'
import { qrSvg } from '@/lib/qr'

// The card under the song on the wall board. It rotates every 14 seconds through numbers, the live vote, the next show and a sign-up card, and each
// card has its own QR code that says what scanning it does (and, when the screen has a name, which screen the scan came from).
const EVERY_MS = 14_000
const HOUR = 3_600_000

function Qr({ url }: { url: string }) {
  const q = useMemo(() => qrSvg(url), [url])
  return (
    <svg className="hw-scene-qr" viewBox={`0 0 ${q.size} ${q.size}`} role="img" aria-label="QR code" shapeRendering="crispEdges">
      <rect width={q.size} height={q.size} fill="#fff" /><path d={q.d} fill="#000" />
    </svg>
  )
}

export default function BoardScenes({ data, display, listenersNow }: { data: BoardData | null; display: { id: string; name: string } | null; listenersNow: number }) {
  const scenes = boardScenes(data)
  const [step, setStep] = useState(0)
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const a = setInterval(() => setStep(s => s + 1), EVERY_MS)
    const b = setInterval(() => setNow(Date.now()), 5_000)
    return () => { clearInterval(a); clearInterval(b) }
  }, [])
  const scene: Scene = scenes[step % scenes.length]
  const url = scanUrl(display?.id ?? null, scene)
  const here = data?.display
  const hello = here?.recent.length ? here.recent[here.recent.length - 1] : null
  const fresh = hello && now - hello.at < 10 * 60_000 ? hello : null

  let body: React.ReactNode, caption: string
  if (scene === 'stats') {
    const n = listenersShown(data?.listenersToday ?? 0, listenersNow)
    body = (
      <>
        <div className="hw-scene-big">{n.toLocaleString()}</div>
        <h4>{n === 1 ? 'listener today' : 'listeners today'}</h4>
        {here && here.hereToday > 0 && <p>{here.hereToday} here at {here.name}</p>}
        {fresh && <p>👋 {fresh.n} just joined</p>}
      </>
    )
    caption = display ? `Scan to join ${display.name}` : 'Scan to listen along'
  } else if (scene === 'vote' && data?.vote) {
    const bars = voteBars(data.vote.options)
    const left = minutesLeft(data.vote.blockEnd - HOUR - 60_000, now)
    body = (
      <>
        <h4>You pick the next hour</h4>
        <div className="hw-vbars">
          {bars.map(b => (
            <div key={b.label} className="hw-vbar"><span>{b.label}</span><i><b style={{ width: `${Math.max(b.pct, b.count ? 8 : 0)}%` }} /></i><em>{b.count}</em></div>
          ))}
        </div>
        {left && <p>Voting closes in {left}</p>}
      </>
    )
    caption = 'Scan to cast your vote'
  } else if (scene === 'next' && data?.next) {
    const t = new Date(data.next.startAt)
    body = (
      <>
        <p className="hw-scene-kicker">Up next</p>
        <h4>{data.next.title}</h4>
        <p>{t.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}{t.toDateString() !== new Date(now).toDateString() ? ` · ${t.toLocaleDateString([], { weekday: 'short' })}` : ''}{data.next.hosts ? ` · ${data.next.hosts}` : ''}</p>
      </>
    )
    caption = 'Scan for the full schedule'
  } else if (scene === 'leaders' && data?.leaders?.length) {
    body = (
      <>
        <h4>Trivia leaders this week</h4>
        <div className="hw-vbars">
          {data.leaders.map((l, i) => <div key={i} className="hw-vbar hw-lead"><span>{i + 1}. {l.name}</span><em>{l.pts}</em></div>)}
        </div>
      </>
    )
    caption = 'Scan to play trivia'
  } else {
    body = (
      <>
        <h4>Join Babson Radio</h4>
        <ul><li>Vote on what plays next</li><li>React live on this screen</li><li>Host your own show</li></ul>
      </>
    )
    caption = 'Scan to sign up'
  }

  return (
    <div className="hw-scene" key={`${scene}-${step}`} aria-live="off">
      <div className="hw-scene-body">{body}</div>
      <div className="hw-scene-scan"><Qr url={url} /><span>{caption}</span></div>
    </div>
  )
}
