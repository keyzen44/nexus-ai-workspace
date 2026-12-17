import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // The live-preview host serves the dev server through a proxy; allow it.
  allowedDevOrigins: ['*.e2b.app', '*.arena.ai', 'localhost:3000', '127.0.0.1:3000'],
  experimental: {
    serverActions: {
      bodySizeLimit: '4mb',
    },
  },
  async headers() {
    const isProduction = process.env.NODE_ENV === 'production'
    const common = [
      { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
      { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
      { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
    ]
    if (!isProduction) return [{ source: '/(.*)', headers: common }]

    return [
      {
        source: '/(.*)',
        headers: [
          ...common,
          // CSP is only applied to production builds: the dev server relies on
          // eval for HMR and would be blocked. Kept permissive for inline
          // styles/scripts that Next.js requires, strict on network origins.
          {
            key: 'Content-Security-Policy',
            value: [
              "default-src 'self'",
              "base-uri 'self'",
              "form-action 'self'",
              "object-src 'none'",
              "img-src 'self' data: blob:",
              "font-src 'self' data:",
              "style-src 'self' 'unsafe-inline'",
              "script-src 'self' 'unsafe-inline'",
              "connect-src 'self'",
              'upgrade-insecure-requests',
            ].join('; '),
          },
          { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' },
        ],
      },
    ]
  },
}

export default nextConfig
