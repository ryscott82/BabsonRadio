'use client'

import Rich from '@/components/Rich'
import ContactEmail from '@/components/ContactEmail'
import { INSTAGRAM_URL } from '@/lib/links'
import RoomShell, { useRoom, type RoomShow } from './RoomShell'
import ColumnShell, { Bay } from './ColumnShell'

export interface AboutText { title: string; subtitle: string; sections: { title: string; items: string[] }[]; contactTitle: string }

/** About in the listening room: raised letters on the back wall and four framed cards (the words admins edit in Settings > Page text). */
export default function RoomAbout({ shows, text }: { shows: RoomShow[]; text: AboutText }) {
  return (
    <div className="room-page">
      <RoomShell page="about" shows={shows}>
        <Words text={text} />
      </RoomShell>
      <ColumnShell>
        <Bay>
          <h1 className="mletters flow" style={{ fontSize: 48, margin: '6px 0 12px' }}>{text.title}</h1>
          <p className="note-card flow" style={{ padding: '12px 16px', fontSize: 16, transform: 'none', margin: 0 }}>{text.subtitle}</p>
        </Bay>
        {text.sections.slice(0, 4).map((f, i) => (
          <Bay key={f.title + i}>
            <section className="aframe wh sm flow" style={{ width: '100%', height: 'auto', backgroundPosition: `${-i * 300}px 0` }}>
              <div className="mat"><Frame f={f} i={i} text={text} /></div>
            </section>
          </Bay>
        ))}
      </ColumnShell>
    </div>
  )
}

function Frame({ f, i, text }: { f: AboutText['sections'][number]; i: number; text: AboutText }) {
  const a = 'ink2'
  return (
    <>
      <h2>{f.title}</h2>
      <ul>
        {f.items.map((t, j) => t.startsWith('~')
          ? <li key={j} className="small"><Rich text={t.replace(/^~\s*/, '')} className={a} /></li>
          : <li key={j}><Rich text={t} className={a} /></li>)}
      </ul>
      {i === 3 && (
        <p style={{ margin: '10px 0 0', fontSize: 14, fontWeight: 700, color: '#1b1914' }}>
          {text.contactTitle}: <ContactEmail className={a} />{INSTAGRAM_URL && <> · <a href={INSTAGRAM_URL} target="_blank" rel="noopener noreferrer" className={a}>Instagram</a></>}
        </p>
      )}
    </>
  )
}

function Words({ text }: { text: AboutText }) {
  const { L } = useRoom()
  // the same places the lighting was baked from (Room.dc.html, page "about")
  const x0 = L.cx0 + 40, fw = Math.floor((L.cw - 80 - 72) / 4), fh = 280 + L.extra
  return (
    <>
      <h1 className="mletters" style={{ left: x0, top: 100, fontSize: 72, margin: 0 }}>{text.title}</h1>
      <p className="note-card" style={{ left: L.cx0 + 380, top: 106, width: L.cw - 420, padding: '10px 16px', fontSize: 16, transform: 'none', margin: 0 }}>{text.subtitle}</p>
      {text.sections.slice(0, 4).map((f, i) => {
        const x = x0 + i * (fw + 24), y = 214
        return (
          <div key={f.title + i}>
            <span className="piclight alu" style={{ left: x + 12, top: y - 22, width: fw - 24 }} />
            <section className="aframe wh sm" style={{ left: x, top: y, width: fw, height: fh, backgroundPosition: `${-i * 300}px 0` }}>
              <div className="mat" style={{ overflowY: 'auto' }}><Frame f={f} i={i} text={text} /></div>
            </section>
          </div>
        )
      })}
    </>
  )
}
