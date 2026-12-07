'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/contexts/AuthContext'
import Overview from '@/components/admin/Overview'

// The Admin portal (developers and the club president): everything. E-board have their own pages at /eboard, BabsonARTS at /arts.
export default function AdminPage() {
  const { user, isAdmin, isDirector, loading } = useAuth()
  const router = useRouter()
  useEffect(() => { if (!loading && user && isDirector && !isAdmin) router.replace('/eboard') }, [loading, user, isDirector, isAdmin, router])
  if (!isAdmin) return <div className="min-h-[60vh]" />
  return <Overview />
}
