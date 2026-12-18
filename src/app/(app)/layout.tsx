import { redirect } from 'next/navigation'
import { getCurrentUser, getSettings } from '@/lib/auth/session'
import { projectOptions } from '@/lib/services/projects'
import { unreadCount } from '@/lib/services/notifications'
import { isAiConfigured } from '@/lib/ai/provider'
import { AppShell } from '@/components/layout/app-shell'
import { ThemeSync } from '@/components/theme-sync'

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser()
  if (!user) redirect('/login')

  const [projects, unread, settings] = await Promise.all([
    projectOptions(user.id),
    unreadCount(user.id),
    getSettings(user.id),
  ])

  return (
    <AppShell
      user={{ name: user.name, email: user.email, verified: Boolean(user.emailVerified) }}
      unread={unread}
      projects={projects}
      aiConfigured={isAiConfigured()}
    >
      <ThemeSync theme={settings.theme} accent={settings.accent} />
      {children}
    </AppShell>
  )
}
