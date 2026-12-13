'use client'

export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body style={{ margin: 0, padding: '40px 16px', background: '#fff', color: '#141414', fontFamily: 'system-ui, sans-serif' }}>
        <div style={{ maxWidth: 720, margin: '0 auto' }}>
          <h1>Something went wrong</h1>
          <p>Reload the page. If it keeps happening, let us know.</p>
          <button type="button" onClick={reset}>Try again</button>
        </div>
      </body>
    </html>
  )
}
