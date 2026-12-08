'use client'

import { useRouter } from 'next/navigation'
import { useEffect } from 'react'
import { useAuth } from '@/contexts/AuthContext'
import Section from '@/components/portal/Section'
import { developerLinks } from '@/lib/developerLinks'

/** Developer settings: every page that can break the site. Admins only (developers and the club president). */
export default function DeveloperPage() {
  const { isAdmin, loading } = useAuth()
  const router = useRouter()
  useEffect(() => { if (!loading && !isAdmin) router.replace('/eboard') }, [loading, isAdmin, router])
  if (!isAdmin) return <div className="min-h-[60vh]" />
  return <Section title="Developer settings" sub="Server, passwords, limits and everything that can break the site" links={developerLinks().map(l => ({ href: l.href, title: l.title, text: '' }))} />
}
