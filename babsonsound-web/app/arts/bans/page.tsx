import StrikesPanel from '@/components/admin/strikes/StrikesPanel'

export default function BansPage() {
  return (
    <div className="px-5 lg:px-8 py-6 space-y-6 max-w-4xl">
      <h1 className="text-4xl font-light leading-tight">Bans</h1>
      <p className="text-base">A studio ban is one week without the studio. A semester ban stops hosting and booking until the semester ends. Both email the person. Only BabsonARTS and Admins can issue a ban, and only an Admin can excuse a strike.</p>
      <StrikesPanel />
    </div>
  )
}
