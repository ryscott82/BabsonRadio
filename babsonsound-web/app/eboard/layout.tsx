import PortalShell from '@/components/portal/PortalShell'
import { opsFont } from '@/components/admin/opsFont'

/** The E-board pages: shows, events, marketing and people, on paper with a short menu of their own. Admins land here too. */
export default function EboardLayout({ children }: { children: React.ReactNode }) {
  return <div className={`ops ops-hub ops-paper ${opsFont.variable} min-h-screen`}><PortalShell portal="eboard">{children}</PortalShell></div>
}
