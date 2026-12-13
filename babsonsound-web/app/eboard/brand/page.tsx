'use client'

import { useEffect, useState } from 'react'
import { auth } from '@/lib/firebase'

// The brand guidelines deck, for E-board and Admins. The deck is one HTML page with pictures; both come from /api/eboard/brand with the
// person's sign-in, then the pictures are inlined so the page can be shown in a frame. Nothing here is public.
const get = async (f: string) => {
  const token = await auth.currentUser?.getIdToken()
  const res = await fetch(`/api/eboard/brand?f=${encodeURIComponent(f)}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} })
  if (!res.ok) throw new Error(res.status === 403 || res.status === 401 ? 'This is for the E-board.' : 'Could not load the guidelines.')
  return res
}
const dataUrl = (b: Blob) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => no(r.error); r.readAsDataURL(b) })

export default function BrandPage() {
  const [doc, setDoc] = useState('')
  const [error, setError] = useState('')
  useEffect(() => {
    let live = true
    ;(async () => {
      try {
        let html = await (await get('index.html')).text()
        const files = [...new Set([...html.matchAll(/src="(img\/[^"]+)"/g)].map(m => m[1]))]
        const urls = new Map<string, string>()
        await Promise.all(files.map(async f => { urls.set(f, await dataUrl(await (await get(f)).blob())) }))
        for (const [f, u] of urls) html = html.split(`src="${f}"`).join(`src="${u}"`)
        // The deck's search box and print button need scripts, which the site's security rules block inside the frame: leave them out rather than show dead controls.
        html = html.replace(/<input id=q[^>]*>/, '').replace(/<button onclick="print\(\)">[^<]*<\/button>/, '')
        if (live) setDoc(html)
      } catch (e) { if (live) setError(e instanceof Error ? e.message : 'Could not load the guidelines.') }
    })()
    return () => { live = false }
  }, [])
  if (error) return <p role="alert" className="p-6 text-sm text-br-red">{error}</p>
  if (!doc) return <p className="p-6 text-sm text-br-dk-sub">Loading the brand guidelines…</p>
  return <iframe title="Babson Sound brand guidelines" srcDoc={doc} sandbox="" className="w-full border-0" style={{ display: 'block', height: 'calc(100dvh - 4.25rem)', minHeight: 600 }} />
}
