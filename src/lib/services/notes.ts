import { and, asc, desc, eq, ilike, or } from 'drizzle-orm'
import { db } from '@/lib/db'
import { noteFolders, notes, projects } from '@/lib/db/schema'

/** Notes may only link to folders/projects owned by the same user. */
async function assertNoteRelations(userId: string, folderId: string | null | undefined, projectId: string | null | undefined) {
  if (folderId) {
    const [folder] = await db
      .select({ id: noteFolders.id })
      .from(noteFolders)
      .where(and(eq(noteFolders.id, folderId), eq(noteFolders.userId, userId)))
      .limit(1)
    if (!folder) throw new NotFoundError('Folder not found.')
  }
  if (projectId) {
    const [project] = await db
      .select({ id: projects.id })
      .from(projects)
      .where(and(eq(projects.id, projectId), eq(projects.userId, userId)))
      .limit(1)
    if (!project) throw new NotFoundError('Project not found.')
  }
}
import { NotFoundError } from '@/lib/env'
import type { z } from 'zod'
import type { noteInputSchema, folderInputSchema } from '@/lib/validation/workspace'
import { logActivity } from './activity'

export async function listNotes(userId: string, filters: { search?: string; folderId?: string; projectId?: string } = {}) {
  const conditions = [eq(notes.userId, userId)]
  if (filters.folderId) conditions.push(eq(notes.folderId, filters.folderId))
  if (filters.projectId) conditions.push(eq(notes.projectId, filters.projectId))
  if (filters.search) {
    conditions.push(or(ilike(notes.title, `%${filters.search}%`), ilike(notes.plainText, `%${filters.search}%`))!)
  }

  const rows = await db
    .select({
      note: notes,
      folderName: noteFolders.name,
      folderColor: noteFolders.color,
      projectName: projects.name,
    })
    .from(notes)
    .leftJoin(noteFolders, eq(noteFolders.id, notes.folderId))
    .leftJoin(projects, eq(projects.id, notes.projectId))
    .where(and(...conditions))
    .orderBy(desc(notes.isPinned), desc(notes.updatedAt))

  return rows.map((row) => ({
    ...row.note,
    folderName: row.folderName,
    folderColor: row.folderColor,
    projectName: row.projectName,
    excerpt: row.note.plainText.slice(0, 180),
  }))
}

export async function getNote(userId: string, id: string) {
  const [row] = await db
    .select()
    .from(notes)
    .where(and(eq(notes.id, id), eq(notes.userId, userId)))
    .limit(1)
  if (!row) throw new NotFoundError('Note not found.')
  return row
}

export async function createNote(userId: string, input: z.infer<typeof noteInputSchema>) {
  await assertNoteRelations(userId, input.folderId, input.projectId)
  const [row] = await db
    .insert(notes)
    .values({
      userId,
      title: input.title || 'Untitled note',
      content: input.content,
      plainText: input.plainText,
      folderId: input.folderId,
      projectId: input.projectId,
      tags: input.tags,
      isPinned: input.isPinned,
    })
    .returning()
  await logActivity({
    userId,
    entityType: 'note',
    entityId: row.id,
    action: 'created',
    summary: `Created note “${row.title}”`,
  })
  return row
}

export async function updateNote(userId: string, id: string, input: Partial<z.infer<typeof noteInputSchema>>) {
  await assertNoteRelations(userId, input.folderId, input.projectId)
  const [row] = await db
    .update(notes)
    .set({ ...input, updatedAt: new Date() })
    .where(and(eq(notes.id, id), eq(notes.userId, userId)))
    .returning()
  if (!row) throw new NotFoundError('Note not found.')
  return row
}

export async function deleteNote(userId: string, id: string) {
  const [row] = await db
    .delete(notes)
    .where(and(eq(notes.id, id), eq(notes.userId, userId)))
    .returning()
  if (!row) throw new NotFoundError('Note not found.')
  await logActivity({
    userId,
    entityType: 'note',
    entityId: id,
    action: 'deleted',
    summary: `Deleted note “${row.title}”`,
  })
}

export async function listFolders(userId: string) {
  const rows = await db
    .select()
    .from(noteFolders)
    .where(eq(noteFolders.userId, userId))
    .orderBy(asc(noteFolders.position))
  return rows
}

export async function createFolder(userId: string, input: z.infer<typeof folderInputSchema>) {
  const [row] = await db
    .insert(noteFolders)
    .values({ userId, name: input.name, color: input.color, position: Date.now() })
    .returning()
  return row
}

export async function deleteFolder(userId: string, id: string) {
  const [row] = await db
    .delete(noteFolders)
    .where(and(eq(noteFolders.id, id), eq(noteFolders.userId, userId)))
    .returning()
  if (!row) throw new NotFoundError('Folder not found.')
}
