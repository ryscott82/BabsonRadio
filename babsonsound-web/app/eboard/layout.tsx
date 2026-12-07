import PortalShell from '@/components/portal/PortalShell'
import { opsFont } from '@/components/admin/opsFont'

/** The E-board backend: resource pages for shows, events, marketing and people. Same plain look as the rest, with a short menu of its own. */
export default function EboardLayout({ children }: { children: React.ReactNode }) {
  return <div className={`ops ops-hub ${opsFont.variable} min-h-screen`}><PortalShell portal="eboard">{children}</PortalShell></div>
}
