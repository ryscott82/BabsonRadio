import PortalShell from '@/components/portal/PortalShell'
import { opsFont } from '@/components/admin/opsFont'

/** BabsonARTS Radio Portal: same paper look as the E-board pages, with a menu of its own. */
export default function ArtsLayout({ children }: { children: React.ReactNode }) {
  return <div className={`ops ops-hub ops-paper ${opsFont.variable} min-h-screen`}><PortalShell portal="arts">{children}</PortalShell></div>
}
