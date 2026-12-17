import type { Metadata } from 'next'
import { requireUser, getSettings } from '@/lib/auth/session'
import { aiProviderInfo } from '@/lib/ai/provider'
import { PageHeader } from '@/components/page-header'
import { SettingsView } from '@/components/settings/settings-view'

export const metadata: Metadata = { title: 'Settings' }
export const dynamic = 'force-dynamic'

export default async function SettingsPage() {
  const user = await requireUser()
  const settings = await getSettings(user.id)
  const provider = aiProviderInfo()

  return (
    <div>
      <PageHeader eyebrow="Workspace" title="Settings" description="Profile, security, appearance, notifications, AI behaviour and your data." />
      <SettingsView
        user={{
          name: user.name,
          email: user.email,
          emailVerified: user.emailVerified ? user.emailVerified.toISOString() : null,
          createdAt: user.createdAt.toISOString(),
          isDemo: user.isDemo,
        }}
        settings={{
          theme: settings.theme,
          accent: settings.accent,
          timezone: settings.timezone,
          weekStartsOn: settings.weekStartsOn,
          workingHoursStart: settings.workingHoursStart,
          workingHoursEnd: settings.workingHoursEnd,
          focusSessionMinutes: settings.focusSessionMinutes,
          dailyTaskGoal: settings.dailyTaskGoal,
          notificationsEnabled: settings.notificationsEnabled,
          notifyDueSoon: settings.notifyDueSoon,
          notifyOverdue: settings.notifyOverdue,
          notifyAutomations: settings.notifyAutomations,
          emailDigest: settings.emailDigest,
          aiTone: settings.aiTone,
          aiVerbosity: settings.aiVerbosity,
          aiAutoSuggest: settings.aiAutoSuggest,
          aiDataAccess: settings.aiDataAccess,
          aiModel: settings.aiModel,
        }}
        aiConfigured={provider.configured}
        envModel={provider.model}
      />
    </div>
  )
}
