import PortalShell from '@/components/portal/PortalShell'
import { opsFont } from '@/components/admin/opsFont'

/** BabsonARTS portal: the communications management pages for Babson Arts and Sound, with a short menu of its own. */
export default function ArtsLayout({ children }: { children: React.ReactNode }) {
  return <div className={`ops ops-hub ${opsFont.variable} min-h-screen`}><PortalShell portal="arts">{children}</PortalShell></div>
}
