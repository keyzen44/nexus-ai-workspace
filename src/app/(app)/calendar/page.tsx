import type { Metadata } from 'next'
import { requireUser, getSettings } from '@/lib/auth/session'
import { listTasks } from '@/lib/services/tasks'
import { PageHeader } from '@/components/page-header'
import { CalendarView } from '@/components/calendar/calendar-view'

export const metadata: Metadata = { title: 'Smart Calendar' }
export const dynamic = 'force-dynamic'

export default async function CalendarPage() {
  const user = await requireUser()
  const [tasks, settings] = await Promise.all([listTasks(user.id, { limit: 100, sort: 'due' }), getSettings(user.id)])

  return (
    <div>
      <PageHeader
        eyebrow="Time"
        title="Smart Calendar"
        description="Your schedule with conflict detection, drag-to-reschedule and AI-planned focus blocks built from real availability."
      />
      <CalendarView
        tasks={tasks.map((task) => ({ id: task.id, title: task.title }))}
        weekStartsOn={settings.weekStartsOn === 0 ? 0 : 1}
      />
    </div>
  )
}
