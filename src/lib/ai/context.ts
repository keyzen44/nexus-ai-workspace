import { and, asc, desc, eq, gte, ne, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { calendarEvents, goals, notes, projects, tasks } from '@/lib/db/schema'

export type WorkspaceContext = {
  generatedAt: string
  includeContent: boolean
  counts: { tasks: number; completed: number; overdue: number; projects: number; notes: number; goals: number }
  today: { title: string; status: string; priority: string; due: string | null }[]
  upcomingDeadlines: { title: string; due: string; priority: string; status: string }[]
  overdue: { title: string; due: string; priority: string }[]
  projects: { name: string; status: string; progress: number; due: string | null }[]
  goals: { title: string; category: string; progress: number; target: string | null }[]
  events: { title: string; start: string; end: string; location: string | null }[]
  notes: { title: string; excerpt: string; updatedAt: string }[]
  summaryText: string
}

const MAX_NOTES = 6

/**
 * Builds a compact, factual snapshot of the *authorised* user's workspace.
 * When the user disables AI data access in settings only aggregate counts are
 * shared with the model — never task titles or note content.
 */
export async function buildWorkspaceContext(userId: string, includeContent = true): Promise<WorkspaceContext> {
  const now = new Date()
  const startOfToday = new Date(now)
  startOfToday.setHours(0, 0, 0, 0)
  const endOfToday = new Date(startOfToday)
  endOfToday.setDate(endOfToday.getDate() + 1)
  const weekAhead = new Date(startOfToday)
  weekAhead.setDate(weekAhead.getDate() + 7)

  const [countRow] = await db
    .select({
      tasks: sql<number>`count(*)::int`,
      completed: sql<number>`count(*) filter (where ${tasks.status} = 'COMPLETED')::int`,
      overdue: sql<number>`count(*) filter (where ${tasks.status} <> 'COMPLETED' and ${tasks.dueDate} < now())::int`,
    })
    .from(tasks)
    .where(eq(tasks.userId, userId))

  const [projectCount] = await db
    .select({ value: sql<number>`count(*)::int` })
    .from(projects)
    .where(eq(projects.userId, userId))
  const [noteCount] = await db
    .select({ value: sql<number>`count(*)::int` })
    .from(notes)
    .where(eq(notes.userId, userId))
  const [goalCount] = await db
    .select({ value: sql<number>`count(*)::int` })
    .from(goals)
    .where(and(eq(goals.userId, userId), eq(goals.status, 'ACTIVE')))

  const counts = {
    tasks: countRow?.tasks ?? 0,
    completed: countRow?.completed ?? 0,
    overdue: countRow?.overdue ?? 0,
    projects: projectCount?.value ?? 0,
    notes: noteCount?.value ?? 0,
    goals: goalCount?.value ?? 0,
  }

  if (!includeContent) {
    return {
      generatedAt: now.toISOString(),
      includeContent,
      counts,
      today: [],
      upcomingDeadlines: [],
      overdue: [],
      projects: [],
      goals: [],
      events: [],
      notes: [],
      summaryText: `Workspace totals only (content access disabled by the user): ${counts.tasks} tasks, ${counts.completed} completed, ${counts.overdue} overdue, ${counts.projects} projects, ${counts.goals} active goals, ${counts.notes} notes.`,
    }
  }

  const [todayRows, deadlineRows, overdueRows, projectRows, goalRows, eventRows, noteRows] = await Promise.all([
    db
      .select()
      .from(tasks)
      .where(and(eq(tasks.userId, userId), ne(tasks.status, 'COMPLETED'), gte(tasks.dueDate, startOfToday), sql`${tasks.dueDate} < ${endOfToday.toISOString()}`))
      .orderBy(asc(tasks.dueDate))
      .limit(12),
    db
      .select()
      .from(tasks)
      .where(and(eq(tasks.userId, userId), ne(tasks.status, 'COMPLETED'), gte(tasks.dueDate, now)))
      .orderBy(asc(tasks.dueDate))
      .limit(12),
    db
      .select()
      .from(tasks)
      .where(and(eq(tasks.userId, userId), ne(tasks.status, 'COMPLETED'), sql`${tasks.dueDate} < now()`))
      .orderBy(asc(tasks.dueDate))
      .limit(12),
    db
      .select()
      .from(projects)
      .where(and(eq(projects.userId, userId), ne(projects.status, 'ARCHIVED')))
      .orderBy(desc(projects.updatedAt))
      .limit(6),
    db
      .select()
      .from(goals)
      .where(and(eq(goals.userId, userId), eq(goals.status, 'ACTIVE')))
      .orderBy(asc(goals.targetDate))
      .limit(6),
    db
      .select()
      .from(calendarEvents)
      .where(and(eq(calendarEvents.userId, userId), gte(calendarEvents.startAt, startOfToday), sql`${calendarEvents.startAt} < ${weekAhead.toISOString()}`))
      .orderBy(asc(calendarEvents.startAt))
      .limit(12),
    db
      .select()
      .from(notes)
      .where(eq(notes.userId, userId))
      .orderBy(desc(notes.updatedAt))
      .limit(MAX_NOTES),
  ])

  const context: WorkspaceContext = {
    generatedAt: now.toISOString(),
    includeContent: true,
    counts,
    today: todayRows.map((task) => ({
      title: task.title,
      status: task.status,
      priority: task.priority,
      due: task.dueDate?.toISOString() ?? null,
    })),
    upcomingDeadlines: deadlineRows.map((task) => ({
      title: task.title,
      due: task.dueDate!.toISOString(),
      priority: task.priority,
      status: task.status,
    })),
    overdue: overdueRows.map((task) => ({
      title: task.title,
      due: task.dueDate!.toISOString(),
      priority: task.priority,
    })),
    projects: projectRows.map((project) => ({
      name: project.name,
      status: project.status,
      progress: project.progress,
      due: project.dueDate?.toISOString() ?? null,
    })),
    goals: goalRows.map((goal) => ({
      title: goal.title,
      category: goal.category,
      progress: goal.progress,
      target: goal.targetDate?.toISOString() ?? null,
    })),
    events: eventRows.map((event) => ({
      title: event.title,
      start: event.startAt.toISOString(),
      end: event.endAt.toISOString(),
      location: event.location,
    })),
    notes: noteRows.map((note) => ({
      title: note.title,
      excerpt: note.plainText.slice(0, 400),
      updatedAt: note.updatedAt.toISOString(),
    })),
    summaryText: '',
  }

  context.summaryText = renderContext(context)
  return context
}

export function renderContext(context: WorkspaceContext) {
  const lines: string[] = []
  lines.push(`Now: ${context.generatedAt}`)
  lines.push(
    `Totals: ${context.counts.tasks} tasks (${context.counts.completed} completed, ${context.counts.overdue} overdue), ${context.counts.projects} projects, ${context.counts.goals} active goals, ${context.counts.notes} notes.`,
  )
  if (!context.includeContent) return lines.join('\n')

  lines.push(`Task counts: ${JSON.stringify(context.counts)}`)
  lines.push(
    context.today.length
      ? `Due today:\n${context.today.map((task) => `- [${task.priority}] ${task.title} (${task.status})`).join('\n')}`
      : 'Due today: none.',
  )
  lines.push(
    context.overdue.length
      ? `Overdue:\n${context.overdue.map((task) => `- ${task.title} (due ${task.due})`).join('\n')}`
      : 'Overdue: none.',
  )
  lines.push(
    context.upcomingDeadlines.length
      ? `Upcoming deadlines:\n${context.upcomingDeadlines.map((task) => `- ${task.title} — ${task.due} (${task.priority})`).join('\n')}`
      : 'Upcoming deadlines: none.',
  )
  lines.push(
    `Projects:\n${context.projects.map((project) => `- ${project.name}: ${project.status}, ${project.progress}% complete`).join('\n') || '- none'}`,
  )
  lines.push(
    `Goals:\n${context.goals.map((goal) => `- ${goal.title} (${goal.category}): ${goal.progress}%`).join('\n') || '- none'}`,
  )
  lines.push(
    `Calendar (next 7 days):\n${context.events.map((event) => `- ${event.title}: ${event.start} → ${event.end}`).join('\n') || '- none'}`,
  )
  lines.push(
    `Recent notes:\n${context.notes.map((note) => `- ${note.title}: ${note.excerpt.replace(/\s+/g, ' ').slice(0, 220)}`).join('\n') || '- none'}`,
  )
  return lines.join('\n')
}
