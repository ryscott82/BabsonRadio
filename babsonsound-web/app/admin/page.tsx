'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'

// There is one home: the E-board pages. Developer settings are a group in that menu. Old links to /admin land there.
export default function AdminPage() {
  const router = useRouter()
  useEffect(() => { router.replace('/eboard') }, [router])
  return <div className="min-h-[60vh]" />
}
