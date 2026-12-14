'use client'

import type { ReactNode } from 'react'
import { useAuth } from '@/contexts/AuthContext'
import PortalShell from '@/components/portal/PortalShell'

/**
 * The admin pages are shared. Everyone sees them inside their own portal: E-board and Admins in the E-board menu (Admins also get the
 * Developer settings group there), BabsonARTS in theirs. There is one home per person, never a separate console.
 */
export default function AdminFrame({ children, notice }: { children: ReactNode; notice?: ReactNode }) {
  const { isAdmin, isDirector, isArts } = useAuth()
  if (!isAdmin && isArts && !isDirector) return <PortalShell portal="arts" notice={notice}>{children}</PortalShell>
  return <PortalShell portal="eboard" notice={notice}>{children}</PortalShell>
}
