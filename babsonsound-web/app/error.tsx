'use client'

import PlainPage from '@/components/PlainPage'

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <PlainPage>
      <div className="mx-auto max-w-3xl px-4 py-10 space-y-3">
        <h1 className="text-3xl font-bold">Something went wrong</h1>
        <p>Try again. If it keeps happening, tell us what you were doing{error.digest ? ` and this code: ${error.digest}` : ''}.</p>
        <button type="button" onClick={reset} className="underline">Try again</button>
      </div>
    </PlainPage>
  )
}
