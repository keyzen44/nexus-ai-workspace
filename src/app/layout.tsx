import type { Metadata, Viewport } from 'next'
import './globals.css'
import { Providers } from '@/components/providers'

export const metadata: Metadata = {
  title: {
    default: 'NEXUS AI Workspace',
    template: '%s · NEXUS AI',
  },
  description:
    'NEXUS AI Workspace — an intelligent productivity platform for tasks, projects, notes, goals, calendar and AI-powered planning.',
  applicationName: 'NEXUS AI Workspace',
  keywords: ['productivity', 'AI assistant', 'tasks', 'projects', 'notes', 'goals', 'calendar'],
  authors: [{ name: 'NEXUS' }],
}

export const viewport: Viewport = {
  themeColor: '#080B14',
  width: 'device-width',
  initialScale: 1,
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="min-h-screen antialiased">
        <Providers>{children}</Providers>
      </body>
    </html>
  )
}
