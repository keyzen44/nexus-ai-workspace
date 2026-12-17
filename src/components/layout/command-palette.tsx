'use client'

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import {
  ArrowRight,
  CalendarDays,
  CheckSquare,
  Clock,
  Command,
  FileText,
  FolderKanban,
  Loader2,
  NotebookPen,
  Search,
  Target,
} from 'lucide-react'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { Badge } from '@/components/ui/badge'
import { NAV_ITEMS } from '@/lib/navigation'
import { cn } from '@/lib/utils'
import { useUiStore } from '@/lib/stores/ui-store'
import { searchAction } from '@/app/actions/search'

type Result = {
  type: 'task' | 'project' | 'note' | 'goal' | 'event'
  id: string
  title: string
  subtitle: string | null
  meta: string | null
  href: string
}

const TYPE_ICONS = {
  task: CheckSquare,
  project: FolderKanban,
  note: FileText,
  goal: Target,
  event: CalendarDays,
} as const

const TYPE_LABEL: Record<string, string> = {
  task: 'Tasks',
  project: 'Projects',
  note: 'Notes',
  goal: 'Goals',
  event: 'Events',
}

export function CommandPalette() {
  const open = useUiStore((state) => state.commandOpen)
  const setOpen = useUiStore((state) => state.setCommandOpen)
  const setQuickTask = useUiStore((state) => state.setQuickTaskOpen)
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<Result[]>([])
  const [recent, setRecent] = useState<{ query: string }[]>([])
  const [loading, setLoading] = useState(false)
  const [activeIndex, setActiveIndex] = useState(0)
  const [_, startTransition] = useTransition()
  const router = useRouter()
  const inputRef = useRef<HTMLInputElement>(null)
  const latestQueryRef = useRef('')

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setOpen(!open)
      }
      if (event.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [open, setOpen])

  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 40)
    } else {
      setQuery('')
      setResults([])
      setActiveIndex(0)
    }
  }, [open])

  useEffect(() => {
    if (!open) return
    if (query.trim().length < 2) {
      setResults([])
      return
    }
    setLoading(true)
    latestQueryRef.current = query
    const timer = setTimeout(() => {
      startTransition(async () => {
        const response = await searchAction(query)
        // Ignore responses for a query the user has already moved past.
        if (latestQueryRef.current !== query) return
        setLoading(false)
        if (response.ok) {
          setResults(response.data.results)
          setRecent(response.data.recent)
          setActiveIndex(0)
        }
      })
    }, 220)
    return () => clearTimeout(timer)
  }, [query, open])

  const navMatches = useMemo(() => {
    if (!query.trim()) return NAV_ITEMS
    return NAV_ITEMS.filter((item) => item.label.toLowerCase().includes(query.toLowerCase()))
  }, [query])

  const flat = useMemo(() => {
    const items: { href: string; label: string; sub?: string | null }[] = []
    if (!query.trim()) {
      items.push({ href: '#new-task', label: 'Create a new task', sub: 'Quick capture' })
    }
    navMatches.forEach((item) => items.push({ href: item.href, label: item.label, sub: item.description }))
    results.forEach((result) => items.push({ href: result.href, label: result.title, sub: result.subtitle }))
    return items
  }, [navMatches, results, query])

  const go = useCallback(
    (href: string) => {
      setOpen(false)
      if (href === '#new-task') {
        setQuickTask(true)
        return
      }
      router.push(href)
    },
    [router, setOpen, setQuickTask],
  )

  const grouped = useMemo(() => {
    const map = new Map<string, Result[]>()
    for (const result of results) {
      map.set(result.type, [...(map.get(result.type) ?? []), result])
    }
    return [...map.entries()]
  }, [results])

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent hideClose className="max-w-2xl gap-0 p-0">
        <DialogTitle className="sr-only">Search NEXUS workspace</DialogTitle>
        <div className="flex items-center gap-2 border-b border-[rgb(var(--border)/0.1)] px-4 py-3">
          <Search className="h-4 w-4 text-[rgb(var(--muted-foreground))]" />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search tasks, projects, notes, goals, events…"
            className="w-full bg-transparent text-sm outline-none placeholder:text-[rgb(var(--muted-foreground)/0.8)]"
            onKeyDown={(event) => {
              if (event.key === 'ArrowDown') {
                event.preventDefault()
                setActiveIndex((index) => Math.min(index + 1, flat.length - 1))
              }
              if (event.key === 'ArrowUp') {
                event.preventDefault()
                setActiveIndex((index) => Math.max(index - 1, 0))
              }
              if (event.key === 'Enter' && flat[activeIndex]) {
                event.preventDefault()
                go(flat[activeIndex].href)
              }
            }}
          />
          {loading && <Loader2 className="h-4 w-4 animate-spin text-[rgb(var(--muted-foreground))]" />}
          <kbd className="hidden rounded border border-[rgb(var(--border)/0.18)] bg-[rgb(var(--muted)/0.7)] px-1.5 py-0.5 font-mono text-[10px] text-[rgb(var(--muted-foreground))] sm:block">
            esc
          </kbd>
        </div>

        <div className="max-h-[420px] overflow-y-auto p-2">
          {!query.trim() && recent.length > 0 && (
            <div className="mb-2">
              <p className="px-2 py-1 text-[10.5px] font-semibold uppercase tracking-wider text-[rgb(var(--muted-foreground))]">Recent searches</p>
              <div className="flex flex-wrap gap-1.5 px-2 pb-2">
                {recent.map((item) => (
                  <button key={item.query} onClick={() => setQuery(item.query)} className="rounded-full border border-[rgb(var(--border)/0.14)] px-2.5 py-1 text-[11.5px] text-[rgb(var(--muted-foreground))] hover:text-[rgb(var(--foreground))]">
                    <Clock className="mr-1 inline h-3 w-3" />
                    {item.query}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-1">
            {!query.trim() && (
              <p className="px-2 py-1 text-[10.5px] font-semibold uppercase tracking-wider text-[rgb(var(--muted-foreground))]">Quick actions</p>
            )}
            <button
              onClick={() => go('#new-task')}
              onMouseEnter={() => setActiveIndex(0)}
              className={cn(
                'flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px]',
                activeIndex === 0 && !query.trim() ? 'bg-[rgb(var(--muted))]' : 'hover:bg-[rgb(var(--muted)/0.7)]',
              )}
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-md bg-[rgb(var(--accent)/0.14)] text-[rgb(var(--accent))]">
                <CheckSquare className="h-3.5 w-3.5" />
              </span>
              <span className="flex-1">Create a new task</span>
              <Badge variant="secondary">Quick capture</Badge>
            </button>
          </div>

          <div className="mt-2 space-y-0.5">
            {navMatches.length > 0 && (
              <p className="px-2 py-1 text-[10.5px] font-semibold uppercase tracking-wider text-[rgb(var(--muted-foreground))]">Navigate</p>
            )}
            {navMatches.map((item, index) => {
              const offset = query.trim() ? index : index + 1
              return (
                <button
                  key={item.href}
                  onClick={() => go(item.href)}
                  onMouseEnter={() => setActiveIndex(offset)}
                  className={cn(
                    'flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px]',
                    activeIndex === offset ? 'bg-[rgb(var(--muted))]' : 'hover:bg-[rgb(var(--muted)/0.7)]',
                  )}
                >
                  <span className="flex h-7 w-7 items-center justify-center rounded-md bg-[rgb(var(--muted)/0.8)] text-[rgb(var(--muted-foreground))]">
                    <item.icon className="h-3.5 w-3.5" />
                  </span>
                  <span className="flex-1">{item.label}</span>
                  {item.shortcut && <span className="font-mono text-[10px] text-[rgb(var(--muted-foreground))]">{item.shortcut}</span>}
                </button>
              )
            })}
          </div>

          {query.trim().length >= 2 && grouped.length === 0 && !loading && (
            <p className="px-3 py-8 text-center text-[12.5px] text-[rgb(var(--muted-foreground))]">
              No matches for “{query}”. Try a different term.
            </p>
          )}

          {grouped.map(([type, items]) => (
            <div key={type} className="mt-2">
              <p className="px-2 py-1 text-[10.5px] font-semibold uppercase tracking-wider text-[rgb(var(--muted-foreground))]">{TYPE_LABEL[type]}</p>
              {items.map((result, index) => {
                const Icon = TYPE_ICONS[result.type]
                const offset = navMatches.length + (query.trim() ? 0 : 1) + results.findIndex((item) => item.id === result.id && item.type === result.type)
                void index
                return (
                  <button
                    key={`${result.type}-${result.id}`}
                    onClick={() => go(result.href)}
                    onMouseEnter={() => setActiveIndex(offset)}
                    className={cn(
                      'flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left',
                      activeIndex === offset ? 'bg-[rgb(var(--muted))]' : 'hover:bg-[rgb(var(--muted)/0.7)]',
                    )}
                  >
                    <span className="flex h-7 w-7 items-center justify-center rounded-md bg-[rgb(var(--accent)/0.12)] text-[rgb(var(--accent))]">
                      <Icon className="h-3.5 w-3.5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px]">{result.title}</span>
                      {result.subtitle && <span className="block truncate text-[11px] text-[rgb(var(--muted-foreground))]">{result.subtitle}</span>}
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 text-[rgb(var(--muted-foreground))]" />
                  </button>
                )
              })}
            </div>
          ))}
        </div>

        <div className="flex items-center gap-3 border-t border-[rgb(var(--border)/0.1)] px-4 py-2 text-[10.5px] text-[rgb(var(--muted-foreground))]">
          <span className="inline-flex items-center gap-1"><Command className="h-3 w-3" />K toggle</span>
          <span>↑↓ navigate</span>
          <span>↵ open</span>
          <span className="ml-auto inline-flex items-center gap-1"><NotebookPen className="h-3 w-3" /> Search is limited to your workspace</span>
        </div>
      </DialogContent>
    </Dialog>
  )
}
