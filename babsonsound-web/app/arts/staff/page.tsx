import StaffCard from '@/components/arts/StaffCard'

export default function StaffPage() {
  return (
    <div className="px-5 lg:px-8 py-6 space-y-6 max-w-4xl">
      <h1 className="text-4xl font-light leading-tight">Staff</h1>
      <p className="text-base">Add BabsonARTS, E-board and Admin members by email. Only BabsonARTS and Admins can do this. Taking a role away is done by an Admin.</p>
      <StaffCard />
    </div>
  )
}
