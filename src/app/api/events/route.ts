import { NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth/session'
import { listEvents } from '@/lib/services/events'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const url = new URL(request.url)
  const start = new Date(url.searchParams.get('start') ?? Date.now() - 86_400_000)
  const end = new Date(url.searchParams.get('end') ?? Date.now() + 86_400_000)
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return NextResponse.json({ error: 'Invalid range' }, { status: 400 })
  }

  const events = await listEvents(user.id, start, end)
  return NextResponse.json({
    events: events.map((event) => ({
      id: event.id,
      title: event.title,
      description: event.description,
      location: event.location,
      startAt: event.startAt.toISOString(),
      endAt: event.endAt.toISOString(),
      allDay: event.allDay,
      color: event.color,
      category: event.category,
      recurrenceRule: event.recurrenceRule,
      reminderMinutes: event.reminderMinutes,
      taskId: event.taskId,
    })),
  })
}
