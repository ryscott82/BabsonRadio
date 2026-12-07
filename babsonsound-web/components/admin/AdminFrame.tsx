'use client'

import type { ReactNode } from 'react'
import { useAuth } from '@/contexts/AuthContext'
import AdminShell from '@/components/admin/AdminShell'
import PortalShell from '@/components/portal/PortalShell'

/**
 * The admin pages are shared. Admins get the full Settings menu. E-board and BabsonARTS get their own short menu around the same pages,
 * so a page both can open (training, strikes, the poster maker) looks and navigates like the rest of their portal.
 */
export default function AdminFrame({ children }: { children: ReactNode }) {
  const { isAdmin, isDirector, isArts } = useAuth()
  if (!isAdmin && isDirector) return <PortalShell portal="eboard">{children}</PortalShell>
  if (!isAdmin && isArts) return <PortalShell portal="arts">{children}</PortalShell>
  return <AdminShell>{children}</AdminShell>
}
