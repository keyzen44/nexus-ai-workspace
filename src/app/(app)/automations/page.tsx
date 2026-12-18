import type { Metadata } from 'next'
import { requireUser } from '@/lib/auth/session'
import { ensureDefaultAutomations, listAutomations, listExecutions } from '@/lib/services/automations'
import { PageHeader } from '@/components/page-header'
import { AutomationsView } from '@/components/automations/automations-view'

export const metadata: Metadata = { title: 'Automations' }
export const dynamic = 'force-dynamic'

export default async function AutomationsPage() {
  const user = await requireUser()
  await ensureDefaultAutomations(user.id)
  const [rows, executions] = await Promise.all([listAutomations(user.id), listExecutions(user.id, 30)])

  return (
    <div>
      <PageHeader
        eyebrow="Workflow"
        title="Automations"
        description="Rules that connect triggers in your workspace to concrete actions, with a full audit trail and exactly-once execution."
      />
      <AutomationsView
        automations={rows.map((row) => ({
          id: row.id,
          name: row.name,
          description: row.description,
          trigger: row.trigger,
          triggerConfig: (row.triggerConfig ?? {}) as Record<string, unknown>,
          action: row.action,
          actionConfig: (row.actionConfig ?? {}) as Record<string, unknown>,
          enabled: row.enabled,
          lastRunAt: row.lastRunAt ? row.lastRunAt.toISOString() : null,
          runCount: Number(row.runCount ?? 0),
          failureCount: Number(row.failureCount ?? 0),
        }))}
        executions={executions.map((execution) => ({
          id: execution.id,
          automationName: execution.automationName,
          status: execution.status,
          message: execution.message,
          startedAt: execution.startedAt.toISOString(),
        }))}
      />
    </div>
  )
}
