'use client'

import { useMemo, useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { FileText, FolderPlus, NotebookPen, Pin, PinOff, Plus, Search, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { EmptyState } from '@/components/ui/empty-state'
import { createFolderAction, createNoteAction, deleteNoteAction, togglePinNoteAction } from '@/app/actions/notes'
import { cn } from '@/lib/utils'
import { TimeAgo } from '@/components/ui/time-ago'

export type ClientNote = {
  id: string
  title: string
  excerpt: string
  folderId: string | null
  folderName: string | null
  folderColor: string | null
  projectName: string | null
  isPinned: boolean
  tags: string[]
  updatedAt: string
}

export function NotesView({
  notes,
  folders,
}: {
  notes: ClientNote[]
  folders: { id: string; name: string; color: string }[]
}) {
  const router = useRouter()
  const [, startTransition] = useTransition()
  const [search, setSearch] = useState('')
  const [folder, setFolder] = useState('ALL')
  const [folderOpen, setFolderOpen] = useState(false)
  const [folderName, setFolderName] = useState('')

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()
    return notes.filter((note) => {
      if (folder === 'PINNED' && !note.isPinned) return false
      if (folder !== 'ALL' && folder !== 'PINNED' && note.folderId !== folder) return false
      if (term && !`${note.title} ${note.excerpt} ${note.tags.join(' ')}`.toLowerCase().includes(term)) return false
      return true
    })
  }, [notes, search, folder])

  const create = () => {
    startTransition(async () => {
      const result = await createNoteAction({ title: 'Untitled note', content: '', plainText: '', tags: [], isPinned: false })
      if (!result.ok) {
        toast.error(result.error)
        return
      }
      router.push(`/notes/${result.data.id}`)
    })
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[220px_1fr]">
      <aside className="space-y-1.5">
        <Button size="sm" className="w-full" onClick={create}>
          <Plus className="h-3.5 w-3.5" /> New note
        </Button>
        <nav className="space-y-0.5 pt-1">
          {[
            { id: 'ALL', label: 'All notes', count: notes.length },
            { id: 'PINNED', label: 'Pinned', count: notes.filter((note) => note.isPinned).length },
          ].map((item) => (
            <button
              key={item.id}
              onClick={() => setFolder(item.id)}
              className={cn(
                'flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-[12.5px] transition-colors',
                folder === item.id ? 'bg-[rgb(var(--accent)/0.14)] text-[rgb(var(--foreground))]' : 'text-[rgb(var(--muted-foreground))] hover:bg-[rgb(var(--muted)/0.6)]',
              )}
            >
              <span className="flex items-center gap-2"><FileText className="h-3.5 w-3.5" /> {item.label}</span>
              <span className="text-[10.5px]">{item.count}</span>
            </button>
          ))}
        </nav>
        <div className="flex items-center justify-between px-2.5 pt-3">
          <p className="text-[10.5px] font-semibold uppercase tracking-wider text-[rgb(var(--muted-foreground))]">Folders</p>
          <button onClick={() => setFolderOpen(true)} aria-label="New folder" className="text-[rgb(var(--muted-foreground))] hover:text-[rgb(var(--foreground))]">
            <FolderPlus className="h-3.5 w-3.5" />
          </button>
        </div>
        <div className="space-y-0.5">
          {folders.map((item) => (
            <button
              key={item.id}
              onClick={() => setFolder(item.id)}
              className={cn(
                'flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-[12.5px] transition-colors',
                folder === item.id ? 'bg-[rgb(var(--accent)/0.14)] text-[rgb(var(--foreground))]' : 'text-[rgb(var(--muted-foreground))] hover:bg-[rgb(var(--muted)/0.6)]',
              )}
            >
              <span className="h-2 w-2 rounded-full" style={{ background: item.color }} />
              <span className="truncate">{item.name}</span>
            </button>
          ))}
          {folders.length === 0 && <p className="px-2.5 text-[11px] text-[rgb(var(--muted-foreground))]">No folders yet.</p>}
        </div>
      </aside>

      <div className="space-y-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[rgb(var(--muted-foreground))]" />
          <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search notes…" className="h-9 pl-8 text-[13px]" />
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            icon={NotebookPen}
            title={notes.length === 0 ? 'No notes yet' : 'No notes match your search'}
            description={notes.length === 0 ? 'Capture ideas, meeting notes and research in rich text with AI assistance.' : 'Try a different keyword or folder.'}
            action={notes.length === 0 ? <Button size="sm" onClick={create}><Plus className="h-3.5 w-3.5" /> New note</Button> : undefined}
          />
        ) : (
          <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
            {filtered.map((note) => (
              <Card key={note.id} interactive className="group flex flex-col p-3.5">
                <div className="flex items-start justify-between gap-2">
                  <Link href={`/notes/${note.id}`} className="min-w-0 flex-1">
                    <p className="truncate text-[13.5px] font-semibold leading-tight hover:text-[rgb(var(--accent))]">
                      {note.isPinned && <Pin className="mr-1 inline h-3 w-3 text-[rgb(var(--accent))]" />}
                      {note.title}
                    </p>
                  </Link>
                  <div className="flex items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100">
                    <button
                      aria-label={note.isPinned ? 'Unpin note' : 'Pin note'}
                      onClick={() =>
                        startTransition(async () => {
                          const result = await togglePinNoteAction(note.id, !note.isPinned)
                          if (!result.ok) toast.error(result.error)
                          else router.refresh()
                        })
                      }
                      className="rounded p-1 text-[rgb(var(--muted-foreground))] hover:text-[rgb(var(--accent))]"
                    >
                      {note.isPinned ? <PinOff className="h-3.5 w-3.5" /> : <Pin className="h-3.5 w-3.5" />}
                    </button>
                    <button
                      aria-label="Delete note"
                      onClick={() =>
                        startTransition(async () => {
                          const result = await deleteNoteAction(note.id)
                          if (!result.ok) toast.error(result.error)
                          else {
                            toast.success('Note deleted')
                            router.refresh()
                          }
                        })
                      }
                      className="rounded p-1 text-[rgb(var(--muted-foreground))] hover:text-[rgb(var(--error))]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <Link href={`/notes/${note.id}`} className="mt-1.5 line-clamp-3 text-[11.5px] leading-relaxed text-[rgb(var(--muted-foreground))]">
                  {note.excerpt || 'Empty note'}
                </Link>
                <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[10px] text-[rgb(var(--muted-foreground))]">
                  {note.folderName && (
                    <span className="inline-flex items-center gap-1">
                      <span className="h-1.5 w-1.5 rounded-full" style={{ background: note.folderColor ?? '#6366F1' }} />
                      {note.folderName}
                    </span>
                  )}
                  {note.projectName && <Badge variant="secondary" className="px-1.5 py-0 text-[9.5px]">{note.projectName}</Badge>}
                  <span className="ml-auto"><TimeAgo date={note.updatedAt} /></span>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>

      <Dialog open={folderOpen} onOpenChange={setFolderOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New folder</DialogTitle>
            <DialogDescription>Group related notes together.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label>Folder name</Label>
              <Input value={folderName} onChange={(event) => setFolderName(event.target.value)} placeholder="Research" />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setFolderOpen(false)}>Cancel</Button>
              <Button
                onClick={() =>
                  startTransition(async () => {
                    const result = await createFolderAction({ name: folderName, color: '#6366F1' })
                    if (!result.ok) {
                      toast.error(result.error)
                      return
                    }
                    setFolderName('')
                    setFolderOpen(false)
                    toast.success('Folder created')
                    router.refresh()
                  })
                }
                disabled={!folderName.trim()}
              >
                Create folder
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
