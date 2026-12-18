import type { Metadata } from 'next'
import { desc, eq } from 'drizzle-orm'
import { requireUser } from '@/lib/auth/session'
import { db } from '@/lib/db'
import { conversations } from '@/lib/db/schema'
import { aiProviderInfo } from '@/lib/ai/provider'
import { PageHeader } from '@/components/page-header'
import { AssistantView } from '@/components/assistant/assistant-view'

export const metadata: Metadata = { title: 'AI Assistant' }
export const dynamic = 'force-dynamic'

export default async function AssistantPage() {
  const user = await requireUser()
  const provider = aiProviderInfo()
  const rows = await db
    .select({ id: conversations.id, title: conversations.title, updatedAt: conversations.updatedAt })
    .from(conversations)
    .where(eq(conversations.userId, user.id))
    .orderBy(desc(conversations.updatedAt))
    .limit(50)

  return (
    <div>
      <PageHeader
        eyebrow="Intelligence"
        title="NEXUS Intelligence"
        description="Context-aware conversations grounded in your real workspace data. No invented tasks, meetings or statistics."
      />
      <AssistantView
        aiConfigured={provider.configured}
        model={provider.model}
        userName={user.name}
        initialConversations={rows.map((row) => ({ id: row.id, title: row.title, updatedAt: row.updatedAt.toISOString() }))}
      />
    </div>
  )
}
