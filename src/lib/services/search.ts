import { and, desc, eq, ilike, or, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { calendarEvents, goals, notes, projects, searchHistory, tasks } from '@/lib/db/schema'

export type SearchResult = {
  type: 'task' | 'project' | 'note' | 'goal' | 'event'
  id: string
  title: string
  subtitle: string | null
  meta: string | null
  href: string
}

/** Unified workspace search. Every query is scoped to the authenticated user. */
export async function searchWorkspace(userId: string, query: string, limitPerType = 5): Promise<SearchResult[]> {
  const term = `%${query}%`

  const [taskRows, projectRows, noteRows, goalRows, eventRows] = await Promise.all([
    db
      .select({ id: tasks.id, title: tasks.title, status: tasks.status, priority: tasks.priority })
      .from(tasks)
      .where(and(eq(tasks.userId, userId), or(ilike(tasks.title, term), ilike(tasks.description, term))))
      .orderBy(desc(tasks.updatedAt))
      .limit(limitPerType),
    db
      .select({ id: projects.id, name: projects.name, status: projects.status, progress: projects.progress })
      .from(projects)
      .where(and(eq(projects.userId, userId), or(ilike(projects.name, term), ilike(projects.description, term))))
      .orderBy(desc(projects.updatedAt))
      .limit(limitPerType),
    db
      .select({ id: notes.id, title: notes.title, plainText: notes.plainText })
      .from(notes)
      .where(and(eq(notes.userId, userId), or(ilike(notes.title, term), ilike(notes.plainText, term))))
      .orderBy(desc(notes.updatedAt))
      .limit(limitPerType),
    db
      .select({ id: goals.id, title: goals.title, category: goals.category, progress: goals.progress })
      .from(goals)
      .where(and(eq(goals.userId, userId), or(ilike(goals.title, term), ilike(goals.description, term))))
      .orderBy(desc(goals.updatedAt))
      .limit(limitPerType),
    db
      .select({ id: calendarEvents.id, title: calendarEvents.title, startAt: calendarEvents.startAt })
      .from(calendarEvents)
      .where(
        and(
          eq(calendarEvents.userId, userId),
          or(ilike(calendarEvents.title, term), ilike(calendarEvents.description, term), ilike(calendarEvents.location, term)),
        ),
      )
      .orderBy(desc(calendarEvents.startAt))
      .limit(limitPerType),
  ])

  return [
    ...taskRows.map((row) => ({
      type: 'task' as const,
      id: row.id,
      title: row.title,
      subtitle: `Task · ${row.status.replace('_', ' ')}`,
      meta: row.priority,
      href: `/tasks?task=${row.id}`,
    })),
    ...projectRows.map((row) => ({
      type: 'project' as const,
      id: row.id,
      title: row.name,
      subtitle: `Project · ${row.progress}% complete`,
      meta: row.status,
      href: `/projects/${row.id}`,
    })),
    ...noteRows.map((row) => ({
      type: 'note' as const,
      id: row.id,
      title: row.title,
      subtitle: row.plainText.slice(0, 90) || 'Note',
      meta: null,
      href: `/notes/${row.id}`,
    })),
    ...goalRows.map((row) => ({
      type: 'goal' as const,
      id: row.id,
      title: row.title,
      subtitle: `Goal · ${row.category.toLowerCase()}`,
      meta: `${row.progress}%`,
      href: `/goals?goal=${row.id}`,
    })),
    ...eventRows.map((row) => ({
      type: 'event' as const,
      id: row.id,
      title: row.title,
      subtitle: `Event · ${new Date(row.startAt).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}`,
      meta: null,
      href: `/calendar?event=${row.id}`,
    })),
  ]
}

export async function recordSearch(userId: string, query: string) {
  const trimmed = query.trim()
  if (!trimmed) return
  await db.insert(searchHistory).values({ userId, query: trimmed })
  await db.execute(
    sql`delete from ${searchHistory} where ${searchHistory.userId} = ${userId} and ${searchHistory.id} not in (
      select id from ${searchHistory} where ${searchHistory.userId} = ${userId} order by created_at desc limit 8
    )`,
  )
}

export async function recentSearches(userId: string, limit = 5) {
  const rows = await db
    .select({ query: searchHistory.query, createdAt: searchHistory.createdAt })
    .from(searchHistory)
    .where(eq(searchHistory.userId, userId))
    .orderBy(desc(searchHistory.createdAt))
    .limit(limit + 4)
  const seen = new Set<string>()
  return rows
    .filter((row) => {
      const key = row.query.toLowerCase()
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
    .slice(0, limit)
}
