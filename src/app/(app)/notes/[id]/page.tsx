import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import { requireUser } from '@/lib/auth/session'
import { getNote, listFolders } from '@/lib/services/notes'
import { projectOptions } from '@/lib/services/projects'
import { NotFoundError } from '@/lib/env'
import { NoteWorkspace } from '@/components/notes/note-workspace'

export const dynamic = 'force-dynamic'

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const user = await requireUser()
  try {
    const note = await getNote(user.id, (await params).id)
    return { title: note.title }
  } catch {
    return { title: 'Note' }
  }
}

export default async function NotePage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser()
  const { id } = await params

  try {
    const [note, folders, projects] = await Promise.all([getNote(user.id, id), listFolders(user.id), projectOptions(user.id)])
    return (
      <NoteWorkspace
        note={{
          id: note.id,
          title: note.title,
          content: note.content,
          isPinned: note.isPinned,
          folderId: note.folderId,
          projectId: note.projectId,
          tags: note.tags,
          updatedAt: note.updatedAt.toISOString(),
        }}
        folders={folders.map((folder) => ({ id: folder.id, name: folder.name }))}
        projects={projects.map((project) => ({ id: project.id, name: project.name }))}
      />
    )
  } catch (error) {
    if (error instanceof NotFoundError) notFound()
    throw error
  }
}
