'use client'

import Link from 'next/link'
import { useAuth } from '@/contexts/AuthContext'
import Gatefold from './Gatefold'
import { useRoom, type Pulled } from './RoomShell'

/** The record taken off the shelf: a show opens as a gatefold sleeve with its episodes; a blank sleeve says how to host a show. */
export default function PulledCard({ pop }: { pop: Pulled }) {
  const { drop } = useRoom()
  const { user, isBabson, isGuest } = useAuth()
  const show = pop.show
  const canHost = !!user && isBabson && !isGuest
  if (show) return <Gatefold show={show} bg={pop.bg} onClose={drop} />
  return (
    <div className="pulled" role="dialog" aria-label="Your show here" style={{ left: pop.x, top: pop.y }}>
      <div className="sl">
        <span className="disc" />
        <span className="face" style={{ background: pop.bg }}>
          <span className="wlabel"><span className="hand">Your show here</span><span className="hole" /><span className="hand2">Ask about hosting</span></span>
        </span>
      </div>
      <div className="info" style={{ position: 'relative' }}>
        <button type="button" className="x" aria-label="Put it back" onClick={drop}>×</button>
        <h3 style={{ margin: 0, fontSize: 22, fontWeight: 700 }}>This could be your show</h3>
        <p style={{ margin: '6px 0 12px', fontSize: 15, lineHeight: 1.35, color: '#2b2720' }}>
          Do the studio training, pick a time in the planner, and your show gets a record on this shelf.
        </p>
        <Link href={canHost ? '/profile' : '/auth'} className="holder alu" style={{ display: 'inline-grid' }}><span>Host a show</span></Link>
      </div>
    </div>
  )
}
