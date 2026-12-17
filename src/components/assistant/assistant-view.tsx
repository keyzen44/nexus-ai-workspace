'use client'

import { useEffect, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Bot, Check, Copy, MessageSquarePlus, RefreshCw, Search, Sparkles, Square, Trash2, User } from 'lucide-react'
import { toast } from 'sonner'
import { motion } from 'framer-motion'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Textarea } from '@/components/ui/textarea'
import { Markdown } from '@/components/markdown'
import { useChatStream } from '@/lib/hooks/use-chat-stream'
import {
  deleteConversationAction,
  getConversationMessagesAction,
  listConversationsAction,
} from '@/app/actions/assistant'
import { cn } from '@/lib/utils'
import { TimeAgo } from '@/components/ui/time-ago'

const SUGGESTIONS = [
  'What should I focus on today?',
  'Plan my week around my deadlines',
  'Which projects are at risk?',
  'Break my portfolio work into tasks',
  'Summarise my recent notes',
  'Which deadlines should I prioritise?',
]

type ConversationSummary = { id: string; title: string; updatedAt: string }

export function AssistantView({
  aiConfigured,
  model,
  initialConversations,
  userName,
}: {
  aiConfigured: boolean
  model: string
  initialConversations: ConversationSummary[]
  userName: string
}) {
  const queryClient = useQueryClient()
  const [search, setSearch] = useState('')
  // Start on a fresh conversation; history is one click away and is not
  // silently loaded behind an empty transcript.
  const [activeId, setActiveId] = useState<string | null>(null)
  const [input, setInput] = useState('')
  const [mode, setMode] = useState<'auto' | 'local'>(aiConfigured ? 'auto' : 'local')
  const [copiedId, setCopiedId] = useState<number | null>(null)
  const [loadingHistory, setLoadingHistory] = useState(false)
  const endRef = useRef<HTMLDivElement>(null)
  const { messages, setMessages, streaming, error, send, stop, reset } = useChatStream({
    onConversation: (id) => {
      setActiveId(id)
      void queryClient.invalidateQueries({ queryKey: ['conversations'] })
    },
  })

  const { data: conversations } = useQuery<ConversationSummary[]>({
    queryKey: ['conversations'],
    queryFn: async () => {
      const result = await listConversationsAction()
      if (!result.ok) return []
      return result.data.conversations.map((conversation) => ({
        id: conversation.id,
        title: conversation.title,
        updatedAt: new Date(conversation.updatedAt).toISOString(),
      }))
    },
    initialData: initialConversations,
  })

  const filteredConversations = (conversations ?? []).filter((conversation) =>
    conversation.title.toLowerCase().includes(search.toLowerCase()),
  )

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages, streaming])

  const loadConversation = async (id: string) => {
    setActiveId(id)
    setLoadingHistory(true)
    const result = await getConversationMessagesAction(id)
    setLoadingHistory(false)
    if (!result.ok) {
      toast.error(result.error)
      return
    }
    setMessages(
      result.data.messages.map((message) => ({
        role: message.role === 'ASSISTANT' ? 'assistant' : 'user',
        content: message.content,
      })),
    )
  }

  const submit = async (text?: string) => {
    const value = (text ?? input).trim()
    if (!value || streaming) return
    setInput('')
    await send({ conversationId: activeId, message: value, mode })
    void queryClient.invalidateQueries({ queryKey: ['conversations'] })
  }

  const regenerate = async () => {
    const lastUser = [...messages].reverse().find((message) => message.role === 'user')
    if (!lastUser) return
    await send({ conversationId: activeId, message: lastUser.content, mode, regenerate: true })
  }

  const removeConversation = async (id: string) => {
    const result = await deleteConversationAction(id)
    if (!result.ok) {
      toast.error(result.error)
      return
    }
    toast.success('Conversation deleted')
    if (activeId === id) {
      reset()
      setActiveId(null)
    }
    void queryClient.invalidateQueries({ queryKey: ['conversations'] })
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[260px_1fr]">
      <aside className="space-y-2">
        <Button
          className="w-full"
          onClick={() => {
            reset()
            setActiveId(null)
          }}
        >
          <MessageSquarePlus className="h-4 w-4" /> New conversation
        </Button>
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[rgb(var(--muted-foreground))]" />
          <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search conversations" className="h-8 pl-8 text-[12px]" />
        </div>
        <ScrollArea className="max-h-[520px]">
          <ul className="space-y-0.5">
            {filteredConversations.map((conversation) => (
              <li key={conversation.id} className="group flex items-center gap-1">
                <button
                  onClick={() => loadConversation(conversation.id)}
                  className={cn(
                    'flex min-w-0 flex-1 flex-col rounded-lg px-2.5 py-1.5 text-left transition-colors',
                    activeId === conversation.id ? 'bg-[rgb(var(--accent)/0.14)]' : 'hover:bg-[rgb(var(--muted)/0.6)]',
                  )}
                >
                  <span className="truncate text-[12.5px]">{conversation.title}</span>
                  <TimeAgo date={conversation.updatedAt} className="text-[10px] text-[rgb(var(--muted-foreground))]" />
                </button>
                <button
                  onClick={() => removeConversation(conversation.id)}
                  aria-label="Delete conversation"
                  className="rounded p-1 text-[rgb(var(--muted-foreground))] opacity-0 transition-opacity hover:text-[rgb(var(--error))] group-hover:opacity-100"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
            {filteredConversations.length === 0 && (
              <li className="px-2.5 py-4 text-[11.5px] text-[rgb(var(--muted-foreground))]">No conversations yet.</li>
            )}
          </ul>
        </ScrollArea>
        <Card className="p-3">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[rgb(var(--muted-foreground))]">Provider</p>
          <div className="mt-1.5 flex items-center gap-1.5">
            <Badge variant={mode === 'local' ? 'secondary' : 'violet'}>{mode === 'local' ? 'Rules engine' : model}</Badge>
          </div>
          {!aiConfigured && (
            <p className="mt-2 text-[10.5px] leading-relaxed text-[rgb(var(--muted-foreground))]">
              No <span className="font-mono">AI_API_KEY</span> configured. NEXUS answers from a deterministic rules engine using your real data — it will never pretend to be an LLM.
            </p>
          )}
          <div className="mt-2 flex gap-1">
            <Button size="sm" variant={mode === 'auto' ? 'default' : 'secondary'} className="h-7 flex-1 text-[11px]" onClick={() => setMode('auto')} disabled={!aiConfigured}>AI provider</Button>
            <Button size="sm" variant={mode === 'local' ? 'default' : 'secondary'} className="h-7 flex-1 text-[11px]" onClick={() => setMode('local')}>Rules</Button>
          </div>
        </Card>
      </aside>

      <Card className="flex h-[calc(100vh-210px)] min-h-[520px] flex-col overflow-hidden p-0">
        <header className="flex items-center gap-2 border-b border-[rgb(var(--border)/0.1)] px-4 py-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-[rgb(var(--accent))] to-[rgb(var(--accent-2))] text-white">
            <Sparkles className="h-4 w-4" />
          </span>
          <div className="flex-1">
            <p className="text-[13px] font-semibold">NEXUS Intelligence</p>
            <p className="text-[10.5px] text-[rgb(var(--muted-foreground))]">
              {mode === 'local' ? 'Offline rules engine · grounded in your workspace' : aiConfigured ? `Connected · ${model}` : 'No provider configured'}
            </p>
          </div>
          {messages.length > 0 && (
            <Button variant="ghost" size="sm" onClick={regenerate} disabled={streaming}>
              <RefreshCw className="h-3.5 w-3.5" /> Regenerate
            </Button>
          )}
        </header>

        <div className="flex-1 overflow-y-auto px-4 py-4">
          {loadingHistory && <p className="text-[12px] text-[rgb(var(--muted-foreground))]">Loading conversation…</p>}
          {messages.length === 0 && !loadingHistory ? (
            <div className="mx-auto max-w-xl space-y-4 py-6">
              <div className="space-y-1.5 text-center">
                <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[rgb(var(--accent))] to-[rgb(var(--accent-2))] text-white">
                  <Sparkles className="h-5 w-5" />
                </motion.div>
                <h2 className="text-lg font-semibold">How can I help, {userName.split(' ')[0]}?</h2>
                <p className="text-[12.5px] text-[rgb(var(--muted-foreground))]">
                  I only use data from your workspace — tasks, projects, notes, goals and calendar. I never invent items that aren&apos;t there.
                </p>
              </div>
              <div className="grid gap-1.5 sm:grid-cols-2">
                {SUGGESTIONS.map((suggestion) => (
                  <button
                    key={suggestion}
                    onClick={() => submit(suggestion)}
                    className="rounded-lg border border-[rgb(var(--border)/0.12)] px-3 py-2 text-left text-[12.5px] text-[rgb(var(--muted-foreground))] transition-colors hover:border-[rgb(var(--accent)/0.35)] hover:text-[rgb(var(--foreground))]"
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="mx-auto max-w-3xl space-y-4">
              {messages.map((message, index) => (
                <div key={index} className={cn('flex gap-2.5', message.role === 'user' ? 'justify-end' : 'justify-start')}>
                  {message.role === 'assistant' && (
                    <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[rgb(var(--accent)/0.16)] text-[rgb(var(--accent))]">
                      <Bot className="h-4 w-4" />
                    </span>
                  )}
                  <div
                    className={cn(
                      'group relative max-w-[86%] rounded-xl px-3.5 py-2.5 text-[13px] leading-relaxed',
                      message.role === 'user'
                        ? 'bg-[rgb(var(--accent))] text-white'
                        : 'border border-[rgb(var(--border)/0.12)] bg-[rgb(var(--surface)/0.6)]',
                    )}
                  >
                    {message.role === 'assistant' ? (
                      message.content ? (
                        <Markdown content={message.content} />
                      ) : (
                        <span className="flex items-center gap-1 text-[rgb(var(--muted-foreground))]">
                          <span className="h-1.5 w-1.5 animate-pulse-soft rounded-full bg-[rgb(var(--accent))]" />
                          <span className="h-1.5 w-1.5 animate-pulse-soft rounded-full bg-[rgb(var(--accent))] [animation-delay:120ms]" />
                          <span className="h-1.5 w-1.5 animate-pulse-soft rounded-full bg-[rgb(var(--accent))] [animation-delay:240ms]" />
                        </span>
                      )
                    ) : (
                      message.content
                    )}
                    {message.role === 'assistant' && message.content && (
                      <div className="mt-2 flex items-center gap-2">
                        <button
                          onClick={async () => {
                            await navigator.clipboard.writeText(message.content)
                            setCopiedId(index)
                            toast.success('Copied')
                            setTimeout(() => setCopiedId(null), 1500)
                          }}
                          className="inline-flex items-center gap-1 text-[10.5px] text-[rgb(var(--muted-foreground))] hover:text-[rgb(var(--foreground))]"
                        >
                          {copiedId === index ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />} Copy
                        </button>
                        {message.source && <Badge variant={message.source === 'ai' ? 'violet' : 'secondary'} className="px-1.5 py-0 text-[9.5px]">{message.source === 'ai' ? 'AI' : 'rules'}</Badge>}
                      </div>
                    )}
                    {message.error && <p className="mt-1 text-[11px] text-[rgb(var(--error))]">{message.error}</p>}
                  </div>
                  {message.role === 'user' && (
                    <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[rgb(var(--muted))] text-[rgb(var(--muted-foreground))]">
                      <User className="h-4 w-4" />
                    </span>
                  )}
                </div>
              ))}
              <div ref={endRef} />
            </div>
          )}
        </div>

        {error && (
          <div className="mx-4 mb-2 flex flex-wrap items-center gap-2 rounded-lg border border-[rgb(var(--error)/0.3)] bg-[rgb(var(--error)/0.08)] px-3 py-2 text-[12px] text-[rgb(var(--error))]">
            <span className="flex-1">{error.message}</span>
            {error.code === 'AI_NOT_CONFIGURED' && (
              <Button size="sm" variant="secondary" onClick={() => setMode('local')}>Use offline rules engine</Button>
            )}
          </div>
        )}

        <footer className="border-t border-[rgb(var(--border)/0.1)] p-3">
          <div className="flex items-end gap-2">
            <Textarea
              value={input}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.shiftKey) {
                  event.preventDefault()
                  void submit()
                }
              }}
              rows={1}
              placeholder={`Ask about your workspace…  (${mode === 'local' ? 'rules engine' : 'AI'})`}
              className="min-h-[44px] resize-none text-[13px]"
            />
            {streaming ? (
              <Button size="icon" variant="secondary" onClick={stop} aria-label="Stop"><Square className="h-4 w-4" /></Button>
            ) : (
              <Button size="icon" onClick={() => submit()} disabled={!input.trim()} aria-label="Send"><Sparkles className="h-4 w-4" /></Button>
            )}
          </div>
          <p className="mt-1.5 text-[10px] text-[rgb(var(--muted-foreground))]">
            NEXUS cannot change your workspace directly — proposed changes always require your approval.
          </p>
        </footer>
      </Card>
    </div>
  )
}
