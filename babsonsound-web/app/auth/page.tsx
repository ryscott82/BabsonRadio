'use client'

import { useRouter } from 'next/navigation'
import { useEffect } from 'react'
import { useAuth } from '@/contexts/AuthContext'
import SignInForm from '@/components/SignInForm'
import { Card } from '@/components/AuthUI'
import { safeNext } from '@/lib/signInPrompt'

export default function AuthPage() {
  const { user, loading } = useAuth()
  const router = useRouter()

  useEffect(() => {
    // Back to the page that sent them here (?next=, same site only), otherwise home.
    if (!loading && user) {
      let next: string | null = null
      try { next = new URLSearchParams(window.location.search).get('next') } catch { /* no address */ }
      router.replace(safeNext(next))
    }
  }, [loading, user, router])

  if (loading) return <Spinner />
  if (user) return <Spinner />
  return <Forms />
}

function Spinner() {
  return (
    <div className="flex items-center justify-center min-h-[60vh]">
      <div className="w-6 h-6 border-2 border-br-gold border-t-transparent rounded-full animate-spin" />
    </div>
  )
}

function Forms() {
  return (
    <Card title="Babson Radio" subtitle="Student radio — Babson College">
      <SignInForm />
    </Card>
  )
}
