import Link from 'next/link'
import type { ReactNode } from 'react'

/** Policy and error pages: plain dark text on a white page, nothing decorative. It covers the whole window (the site's wood, bars and footer stay behind it). */
export default function PlainPage({ children }: { children: ReactNode }) {
  return (
    <div className="plain-page">
      <div className="mx-auto max-w-3xl px-4 pt-4 text-sm"><Link href="/" className="underline">Back to Babson Radio</Link></div>
      {children}
    </div>
  )
}
