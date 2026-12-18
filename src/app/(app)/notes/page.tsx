import type { Metadata } from 'next'
import { requireUser } from '@/lib/auth/session'
import { listFolders, listNotes } from '@/lib/services/notes'
import { PageHeader } from '@/components/page-header'
import { NotesView, type ClientNote } from '@/components/notes/notes-view'

export const metadata: Metadata = { title: 'Notes' }
export const dynamic = 'force-dynamic'

export default async function NotesPage() {
  const user = await requireUser()
  const [notes, folders] = await Promise.all([listNotes(user.id), listFolders(user.id)])

  const clientNotes: ClientNote[] = notes.map((note) => ({
    id: note.id,
    title: note.title,
    excerpt: note.excerpt,
    folderId: note.folderId,
    folderName: note.folderName,
    folderColor: note.folderColor,
    projectName: note.projectName,
    isPinned: note.isPinned,
    tags: note.tags,
    updatedAt: note.updatedAt.toISOString(),
  }))

  return (
    <div>
      <PageHeader
        eyebrow="Knowledge"
        title="Notes"
        description="A rich-text workspace for research, meeting notes and ideas — with AI summaries and task extraction."
      />
      <NotesView notes={clientNotes} folders={folders.map((folder) => ({ id: folder.id, name: folder.name, color: folder.color }))} />
    </div>
  )
}
