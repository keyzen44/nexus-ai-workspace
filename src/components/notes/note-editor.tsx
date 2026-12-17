'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useEditor, EditorContent, type Editor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import Placeholder from '@tiptap/extension-placeholder'
import TaskList from '@tiptap/extension-task-list'
import TaskItem from '@tiptap/extension-task-item'
import { Table, TableCell, TableHeader, TableRow } from '@tiptap/extension-table'
import {
  Bold,
  Code,
  Heading1,
  Heading2,
  Italic,
  List,
  ListChecks,
  ListOrdered,
  Loader2,
  Quote,
  Redo2,
  Strikethrough,
  Table2,
  Undo2,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

type ToolbarButtonProps = {
  onClick: () => void
  active?: boolean
  disabled?: boolean
  label: string
  children: React.ReactNode
}

function ToolbarButton({ onClick, active, disabled, label, children }: ToolbarButtonProps) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-sm"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className={cn('h-7 w-7', active && 'bg-[rgb(var(--accent)/0.18)] text-[rgb(var(--accent))]')}
    >
      {children}
    </Button>
  )
}

export function NoteEditor({
  noteId,
  initialContent,
  initialTitle,
  onDirtyChange,
  onSave,
}: {
  noteId: string
  initialContent: string
  initialTitle: string
  onDirtyChange?: (state: 'idle' | 'saving' | 'saved' | 'error') => void
  onSave: (payload: { title: string; content: string; plainText: string }) => Promise<{ ok: boolean; error?: string }>
}) {
  const [title, setTitle] = useState(initialTitle)
  const titleRef = useRef(initialTitle)
  const dirtyRef = useRef(false)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  // Autosave coordination: a monotonic version guards against clearing the
  // dirty flag when the user typed while a save was in flight, and a single
  // in-flight save prevents two writes from racing and persisting stale text.
  const versionRef = useRef(0)
  const savingRef = useRef(false)
  const pendingRef = useRef(false)
  const appliedContentRef = useRef(initialContent)

  const parsedContent = useMemo(() => {
    if (!initialContent) return ''
    try {
      return JSON.parse(initialContent)
    } catch {
      return initialContent
    }
  }, [initialContent])

  const persist = useCallback(async () => {
    if (!dirtyRef.current) return
    if (savingRef.current) {
      pendingRef.current = true
      return
    }
    const version = versionRef.current
    savingRef.current = true
    setSaveState('saving')
    onDirtyChange?.('saving')
    const editor = editorRef.current
    const content = editor ? JSON.stringify(editor.getJSON()) : ''
    const plainText = editor ? editor.getText() : ''
    const title = titleRef.current || 'Untitled note'
    let ok = false
    try {
      const result = await onSave({ title, content, plainText })
      ok = result.ok
      if (!result.ok && result.error) console.warn('[notes] autosave failed')
    } catch {
      ok = false
    } finally {
      savingRef.current = false
    }
    // Only clear dirty when nothing changed during the request; otherwise the
    // next scheduled save must still run.
    if (versionRef.current === version) dirtyRef.current = false
    if (ok) {
      setSaveState('saved')
      onDirtyChange?.('saved')
    } else {
      setSaveState('error')
      onDirtyChange?.('error')
    }
    if (pendingRef.current || (ok && dirtyRef.current)) {
      pendingRef.current = false
      void persist()
    }
  }, [onDirtyChange, onSave])

  const schedule = useCallback(() => {
    versionRef.current += 1
    dirtyRef.current = true
    setSaveState('saving')
    onDirtyChange?.('saving')
    if (timerRef.current) clearTimeout(timerRef.current)
    timerRef.current = setTimeout(() => {
      void persist()
    }, 900)
  }, [onDirtyChange, persist])

  const editorRef = useRef<Editor | null>(null)
  const editor = useEditor({
    extensions: [
      StarterKit.configure({ heading: { levels: [1, 2, 3] } }),
      Placeholder.configure({ placeholder: 'Start writing… Use the toolbar for structure, checklists and tables.' }),
      TaskList,
      TaskItem.configure({ nested: true }),
      Table.configure({ resizable: false }),
      TableRow,
      TableHeader,
      TableCell,
    ],
    content: parsedContent || '',
    editorProps: {
      attributes: { class: 'tiptap prose-nexus focus:outline-none' },
    },
    immediatelyRender: false,
    onUpdate: () => schedule(),
  })

  useEffect(() => {
    editorRef.current = editor
  }, [editor])

  // Pick up external content changes (e.g. an approved AI rewrite) without
  // discarding unsaved local edits.
  useEffect(() => {
    if (!editor || initialContent === appliedContentRef.current) return
    if (dirtyRef.current) return
    appliedContentRef.current = initialContent
    editor.commands.setContent(parsedContent || '', { emitUpdate: false })
  }, [editor, initialContent, parsedContent])

  useEffect(() => {
    if (!dirtyRef.current) setTitle(initialTitle)
    titleRef.current = dirtyRef.current ? titleRef.current : initialTitle
  }, [initialTitle])

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
        event.preventDefault()
        void persist()
      }
    }
    window.addEventListener('keydown', handler)
    return () => {
      window.removeEventListener('keydown', handler)
      if (timerRef.current) clearTimeout(timerRef.current)
    }
  }, [persist])

  useEffect(() => {
    const flush = () => {
      if (dirtyRef.current && editor) {
        const content = JSON.stringify(editor.getJSON())
        const plainText = editor.getText()
        void fetch('/api/notes/flush', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ noteId, title: titleRef.current, content, plainText }),
          keepalive: true,
        })
      }
    }
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flush()
    }
    window.addEventListener('beforeunload', flush)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      window.removeEventListener('beforeunload', flush)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [editor, noteId])

  if (!editor) {
    return <div className="shimmer h-64 rounded-xl" />
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-0.5 rounded-lg border border-[rgb(var(--border)/0.1)] bg-[rgb(var(--surface)/0.5)] p-1">
        <ToolbarButton label="Bold" active={editor.isActive('bold')} onClick={() => editor.chain().focus().toggleBold().run()}><Bold className="h-3.5 w-3.5" /></ToolbarButton>
        <ToolbarButton label="Italic" active={editor.isActive('italic')} onClick={() => editor.chain().focus().toggleItalic().run()}><Italic className="h-3.5 w-3.5" /></ToolbarButton>
        <ToolbarButton label="Strikethrough" active={editor.isActive('strike')} onClick={() => editor.chain().focus().toggleStrike().run()}><Strikethrough className="h-3.5 w-3.5" /></ToolbarButton>
        <ToolbarButton label="Inline code" active={editor.isActive('code')} onClick={() => editor.chain().focus().toggleCode().run()}><Code className="h-3.5 w-3.5" /></ToolbarButton>
        <span className="mx-1 h-4 w-px bg-[rgb(var(--border)/0.16)]" />
        <ToolbarButton label="Heading 1" active={editor.isActive('heading', { level: 1 })} onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}><Heading1 className="h-3.5 w-3.5" /></ToolbarButton>
        <ToolbarButton label="Heading 2" active={editor.isActive('heading', { level: 2 })} onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}><Heading2 className="h-3.5 w-3.5" /></ToolbarButton>
        <span className="mx-1 h-4 w-px bg-[rgb(var(--border)/0.16)]" />
        <ToolbarButton label="Bullet list" active={editor.isActive('bulletList')} onClick={() => editor.chain().focus().toggleBulletList().run()}><List className="h-3.5 w-3.5" /></ToolbarButton>
        <ToolbarButton label="Numbered list" active={editor.isActive('orderedList')} onClick={() => editor.chain().focus().toggleOrderedList().run()}><ListOrdered className="h-3.5 w-3.5" /></ToolbarButton>
        <ToolbarButton label="Checklist" active={editor.isActive('taskList')} onClick={() => editor.chain().focus().toggleTaskList().run()}><ListChecks className="h-3.5 w-3.5" /></ToolbarButton>
        <ToolbarButton label="Quote" active={editor.isActive('blockquote')} onClick={() => editor.chain().focus().toggleBlockquote().run()}><Quote className="h-3.5 w-3.5" /></ToolbarButton>
        <ToolbarButton label="Code block" active={editor.isActive('codeBlock')} onClick={() => editor.chain().focus().toggleCodeBlock().run()}><Code className="h-3.5 w-3.5" /></ToolbarButton>
        <ToolbarButton label="Insert table" onClick={() => editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}><Table2 className="h-3.5 w-3.5" /></ToolbarButton>
        <span className="mx-1 h-4 w-px bg-[rgb(var(--border)/0.16)]" />
        <ToolbarButton label="Undo" onClick={() => editor.chain().focus().undo().run()} disabled={!editor.can().undo()}><Undo2 className="h-3.5 w-3.5" /></ToolbarButton>
        <ToolbarButton label="Redo" onClick={() => editor.chain().focus().redo().run()} disabled={!editor.can().redo()}><Redo2 className="h-3.5 w-3.5" /></ToolbarButton>
        <span className="ml-auto flex items-center gap-1.5 pr-1 text-[10.5px] text-[rgb(var(--muted-foreground))]">
          {saveState === 'saving' && <><Loader2 className="h-3 w-3 animate-spin" /> Saving…</>}
          {saveState === 'saved' && <>Saved</>}
          {saveState === 'error' && <span className="text-[rgb(var(--error))]">Save failed</span>}
          {saveState === 'idle' && <>Auto-save on</>}
        </span>
      </div>

      <input
        value={title}
        onChange={(event) => {
          const value = event.currentTarget.value
          setTitle(value)
          titleRef.current = value
          schedule()
        }}
        className="w-full bg-transparent text-2xl font-semibold tracking-tight outline-none placeholder:text-[rgb(var(--muted-foreground)/0.6)]"
        placeholder="Untitled note"
        aria-label="Note title"
      />

      <div className="min-h-[420px] rounded-xl border border-[rgb(var(--border)/0.1)] bg-[rgb(var(--card)/0.5)] p-4">
        <EditorContent editor={editor} />
      </div>
    </div>
  )
}
