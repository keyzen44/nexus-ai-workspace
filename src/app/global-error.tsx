'use client'

export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en" className="dark">
      <body style={{ background: '#080B14', color: '#F8FAFC', fontFamily: 'Inter, system-ui, sans-serif', display: 'grid', placeItems: 'center', minHeight: '100vh', margin: 0 }}>
        <div style={{ textAlign: 'center', maxWidth: 420, padding: 24 }}>
          <h1 style={{ fontSize: 20, fontWeight: 600 }}>NEXUS hit an unexpected error</h1>
          <p style={{ fontSize: 13, color: '#94A3B8', marginTop: 8 }}>
            The application shell failed to render. Reload to try again.
          </p>
          <button
            onClick={reset}
            style={{ marginTop: 16, background: '#6366F1', color: 'white', border: 0, borderRadius: 8, padding: '8px 16px', fontSize: 13, cursor: 'pointer' }}
          >
            Reload
          </button>
        </div>
      </body>
    </html>
  )
}
