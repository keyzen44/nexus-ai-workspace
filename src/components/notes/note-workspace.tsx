'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import {
  ArrowLeft,
  CheckSquare,
  ListChecks,
  Loader2,
  Pin,
  PinOff,
  Sparkles,
  Trash2,
  Wand2,
} from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Textarea } from '@/components/ui/textarea'
import { NoteEditor } from './note-editor'
import { deleteNoteAction, togglePinNoteAction, updateNoteAction } from '@/app/actions/notes'
import { applyNoteAiAction, createTasksFromNoteAction, noteAiAction } from '@/app/actions/ai'
import type { NoteAction } from '@/lib/ai/features'

const AI_ACTIONS: { action: NoteAction; label: string }[] = [
  { action: 'summarize', label: 'Summarise' },
  { action: 'action_items', label: 'Action items' },
  { action: 'outline', label: 'Outline' },
  { action: 'rewrite', label: 'Rewrite' },
  { action: 'title', label: 'Suggest title' },
  { action: 'to_tasks', label: 'Convert to tasks' },
]

export function NoteWorkspace({
  note,
  folders,
  projects,
}: {
  note: {
    id: string
    title: string
    content: string
    isPinned: boolean
    folderId: string | null
    projectId: string | null
    tags: string[]
    updatedAt: string
  }
  folders: { id: string; name: string }[]
  projects: { id: string; name: string }[]
}) {
  const router = useRouter()
  const [, startTransition] = useTransition()
  const [pinned, setPinned] = useState(note.isPinned)
  const [folderId, setFolderId] = useState(note.folderId ?? 'none')
  const [projectId, setProjectId] = useState(note.projectId ?? 'none')
  const [tags, setTags] = useState(note.tags.join(', '))
  const [aiAction, setAiAction] = useState<NoteAction | null>(null)
  const [aiResult, setAiResult] = useState<{ content: string; items?: string[]; source: 'ai' | 'rules' } | null>(null)
  const [aiDraft, setAiDraft] = useState('')
  const [aiLoading, setAiLoading] = useState(false)
  const [applying, startApply] = useTransition()

  // Autosave runs often; refreshing the whole route on every keystroke flush
  // would hammer the server. Local editor state stays authoritative while
  // typing, and the list/detail refresh on navigation or after AI changes.
  const save = async (payload: { title: string; content: string; plainText: string }) => {
    const result = await updateNoteAction(note.id, payload)
    return { ok: result.ok, error: result.ok ? undefined : undefined }
  }

  const runAi = async (action: NoteAction) => {
    setAiAction(action)
    setAiResult(null)
    setAiLoading(true)
    const result = await noteAiAction(note.id, action)
    setAiLoading(false)
    if (!result.ok) {
      toast.error(result.error)
      return
    }
    setAiResult(result.data)
    setAiDraft(result.data.content)
  }

  const applyAi = (mode: 'replace' | 'append') => {
    if (!aiAction || !aiDraft.trim()) return
    startApply(async () => {
      if (aiAction === 'title') {
        const result = await updateNoteAction(note.id, { title: aiDraft.trim().slice(0, 160) })
        if (!result.ok) {
          toast.error(result.error)
          return
        }
        toast.success('Title updated')
        setAiAction(null)
        router.refresh()
        return
      }
      const result = await applyNoteAiAction(note.id, aiDraft, mode)
      if (!result.ok) {
        toast.error(result.error)
        return
      }
      toast.success('Note updated with the approved AI content')
      setAiAction(null)
      router.refresh()
    })
  }

  const convertToTasks = () => {
    if (!aiResult?.items?.length) return
    startApply(async () => {
      const result = await createTasksFromNoteAction(note.id, aiResult.items!)
      if (!result.ok) {
        toast.error(result.error)
        return
      }
      toast.success(`${result.data.count} tasks created`)
      setAiAction(null)
      router.refresh()
    })
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Button asChild variant="ghost" size="sm">
            <Link href="/notes"><ArrowLeft className="h-3.5 w-3.5" /> Notes</Link>
          </Button>
          <Badge variant="secondary">Updated {new Date(note.updatedAt).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</Badge>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            variant="ghost"
            size="sm"
            onClick={() =>
              startTransition(async () => {
                const result = await togglePinNoteAction(note.id, !pinned)
                if (!result.ok) toast.error(result.error)
                else {
                  setPinned(!pinned)
                  router.refresh()
                }
              })
            }
          >
            {pinned ? <PinOff className="h-3.5 w-3.5" /> : <Pin className="h-3.5 w-3.5" />} {pinned ? 'Unpin' : 'Pin'}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="text-[rgb(var(--error))] hover:text-[rgb(var(--error))]"
            onClick={() =>
              startTransition(async () => {
                const result = await deleteNoteAction(note.id)
                if (!result.ok) toast.error(result.error)
                else {
                  toast.success('Note deleted')
                  router.push('/notes')
                }
              })
            }
          >
            <Trash2 className="h-3.5 w-3.5" /> Delete
          </Button>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_260px]">
        <div className="min-w-0">
          <NoteEditor noteId={note.id} initialContent={note.content} initialTitle={note.title} onSave={save} />
        </div>

        <aside className="space-y-3">
          <div className="glass rounded-xl p-3">
            <p className="mb-2 flex items-center gap-1.5 text-[12px] font-semibold"><Sparkles className="h-3.5 w-3.5 text-[rgb(var(--accent))]" /> AI actions</p>
            <div className="grid grid-cols-2 gap-1.5">
              {AI_ACTIONS.map((item) => (
                <Button key={item.action} variant="secondary" size="sm" className="justify-start text-[11.5px]" onClick={() => runAi(item.action)}>
                  {item.action === 'to_tasks' ? <CheckSquare className="h-3 w-3" /> : item.action === 'outline' ? <ListChecks className="h-3 w-3" /> : <Wand2 className="h-3 w-3" />}
                  {item.label}
                </Button>
              ))}
            </div>
            <p className="mt-2 text-[10.5px] leading-relaxed text-[rgb(var(--muted-foreground))]">
              Results are previewed and only written when you approve.
            </p>
          </div>

          <div className="glass space-y-2.5 rounded-xl p-3">
            <p className="text-[12px] font-semibold">Organise</p>
            <div className="space-y-1">
              <label className="text-[10.5px] uppercase tracking-wider text-[rgb(var(--muted-foreground))]">Folder</label>
              <Select
                value={folderId}
                onValueChange={(value) =>
                  startTransition(async () => {
                    setFolderId(value)
                    const result = await updateNoteAction(note.id, { folderId: value === 'none' ? null : value })
                    if (!result.ok) toast.error(result.error)
                    else router.refresh()
                  })
                }
              >
                <SelectTrigger className="h-8 text-[12px]"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No folder</SelectItem>
                  {folders.map((folder) => <SelectItem key={folder.id} value={folder.id}>{folder.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <label className="text-[10.5px] uppercase tracking-wider text-[rgb(var(--muted-foreground))]">Project</label>
              <Select
                value={projectId}
                onValueChange={(value) =>
                  startTransition(async () => {
                    setProjectId(value)
                    const result = await updateNoteAction(note.id, { projectId: value === 'none' ? null : value })
                    if (!result.ok) toast.error(result.error)
                    else router.refresh()
                  })
                }
              >
                <SelectTrigger className="h-8 text-[12px]"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No project</SelectItem>
                  {projects.map((project) => <SelectItem key={project.id} value={project.id}>{project.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <label className="text-[10.5px] uppercase tracking-wider text-[rgb(var(--muted-foreground))]">Tags</label>
              <Input
                value={tags}
                onChange={(event) => setTags(event.target.value)}
                onBlur={() =>
                  startTransition(async () => {
                    const result = await updateNoteAction(note.id, {
                      tags: tags.split(',').map((tag) => tag.trim()).filter(Boolean).slice(0, 12),
                    })
                    if (!result.ok) toast.error(result.error)
                    else router.refresh()
                  })
                }
                className="h-8 text-[12px]"
                placeholder="design, research"
              />
            </div>
          </div>
        </aside>
      </div>

      <Dialog open={Boolean(aiAction)} onOpenChange={(open) => !open && setAiAction(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><Sparkles className="h-4 w-4 text-[rgb(var(--accent))]" /> {AI_ACTIONS.find((item) => item.action === aiAction)?.label}</DialogTitle>
            <DialogDescription>
              {aiLoading ? 'Working on your note…' : 'Edit the result below, then choose how to apply it. Nothing is saved until you do.'}
            </DialogDescription>
          </DialogHeader>
          {aiLoading ? (
            <div className="flex items-center gap-2 py-6 text-[12.5px] text-[rgb(var(--muted-foreground))]">
              <Loader2 className="h-4 w-4 animate-spin" /> Generating…
            </div>
          ) : (
            aiResult && (
              <div className="space-y-3">
                <Badge variant={aiResult.source === 'ai' ? 'violet' : 'secondary'}>
                  {aiResult.source === 'ai' ? 'AI generated' : 'Rules-based (extractive)'}
                </Badge>
                <Textarea value={aiDraft} onChange={(event) => setAiDraft(event.target.value)} className="min-h-[220px] font-mono text-[12px]" />
                <div className="flex flex-wrap justify-end gap-2">
                  <Button variant="ghost" onClick={() => setAiAction(null)}>Cancel</Button>
                  {aiAction === 'to_tasks' && aiResult.items && aiResult.items.length > 0 ? (
                    <Button onClick={convertToTasks} loading={applying}>
                      <CheckSquare className="h-3.5 w-3.5" /> Create {aiResult.items.length} tasks
                    </Button>
                  ) : aiAction === 'title' ? (
                    <Button onClick={() => applyAi('replace')} loading={applying}>Use this title</Button>
                  ) : (
                    <>
                      <Button variant="secondary" onClick={() => applyAi('append')} loading={applying}>Append to note</Button>
                      <Button onClick={() => applyAi('replace')} loading={applying}>Replace note</Button>
                    </>
                  )}
                </div>
              </div>
            )
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
