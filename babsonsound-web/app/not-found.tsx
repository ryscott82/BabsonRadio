import PlainPage from '@/components/PlainPage'

export default function NotFound() {
  return (
    <PlainPage>
      <div className="mx-auto max-w-3xl px-4 py-10 space-y-3">
        <h1 className="text-3xl font-bold">Page not found</h1>
        <p>That page does not exist or has moved. Check the address, or go back to the home page.</p>
      </div>
    </PlainPage>
  )
}
