'use client'

import { useMemo } from 'react'
import { qrSvg } from '@/lib/qr'
import { scanUrl } from '@/lib/displays'
import type { TriviaPublic } from '@/lib/trivia'

const LETTERS = ['A', 'B', 'C', 'D']
const label = (t: TriviaPublic) => t.show ? `${t.show}${t.by ? ` · from ${t.by}` : ''}` : t.cat === 'music' ? 'Music' : 'Babson'

/** The big trivia card on the wall board: the question, four answers, a countdown, and a QR code that opens the question on a phone. In the reveal it shows the answer and how many got it. */
export default function TriviaCard({ t, now, displayId }: { t: TriviaPublic; now: number; displayId: string | null }) {
  const q = useMemo(() => qrSvg(scanUrl(displayId, 'trivia')), [displayId])
  const reveal = t.phase === 'reveal'
  const left = Math.max(0, Math.ceil(((reveal ? t.revealEnds : t.closesAt) - now) / 1000))
  const total = reveal ? (t.counts ?? []).reduce((a, b) => a + b, 0) : 0
  const right = reveal && t.correct != null && t.counts ? t.counts[t.correct] : 0
  return (
    <div className="hw-tq" aria-live="off">
      <div className="hw-tq-head"><span className="hw-scene-kicker">Trivia · {label(t)}</span><span className="hw-tq-clock">{reveal ? 'Answer' : `${left}s`}</span></div>
      <h4 className="hw-tq-q">{t.q}</h4>
      <div className="hw-tq-opts">
        {t.options.map((o, i) => {
          const on = reveal && i === t.correct
          const n = t.counts?.[i] ?? 0
          return (
            <div key={i} className={`hw-tq-opt ${reveal ? (on ? 'is-right' : 'is-dim') : ''}`}>
              <b>{LETTERS[i]}</b><span>{o}</span>
              {reveal && total > 0 && <em>{Math.round((n / total) * 100)}%</em>}
            </div>
          )
        })}
      </div>
      <div className="hw-tq-foot">
        <svg className="hw-tq-qr" viewBox={`0 0 ${q.size} ${q.size}`} role="img" aria-label="QR code" shapeRendering="crispEdges"><rect width={q.size} height={q.size} fill="#fff" /><path d={q.d} fill="#000" /></svg>
        <div>
          {reveal
            ? <><strong>{total > 0 ? `${right} of ${total} got it` : 'Nobody answered'}</strong><span>{t.note || 'Next question in about 20 minutes.'}</span></>
            : <><strong>Scan to answer</strong><span>Faster answers score more points. Weekly leaderboard.</span></>}
        </div>
      </div>
      {!reveal && <i className="hw-tq-bar" style={{ ['--left' as string]: `${Math.max(0, Math.min(1, (t.closesAt - now) / (t.closesAt - t.startAt)))}` }} />}
    </div>
  )
}
