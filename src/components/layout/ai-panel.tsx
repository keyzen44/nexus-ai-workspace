'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { motion } from 'framer-motion'
import { ArrowUpRight, Bot, Loader2, Send, Sparkles, Square, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Textarea } from '@/components/ui/textarea'
import { Markdown } from '@/components/markdown'
import { useUiStore } from '@/lib/stores/ui-store'
import { useChatStream } from '@/lib/hooks/use-chat-stream'
import { useRouter } from 'next/navigation'
import { cn } from '@/lib/utils'

const PROMPTS = ['What should I focus on today?', 'Plan my week', 'Which deadlines are at risk?', 'Summarise my recent notes']

export function AiPanel({ aiConfigured, userName }: { aiConfigured: boolean; userName: string }) {
  const open = useUiStore((state) => state.aiPanelOpen)
  const setOpen = useUiStore((state) => state.setAiPanelOpen)
  const router = useRouter()
  const [input, setInput] = useState('')
  const [conversationId, setConversationId] = useState<string | null>(null)
  const [mode, setMode] = useState<'auto' | 'local'>(aiConfigured ? 'auto' : 'local')
  const { messages, send, streaming, error, stop, reset } = useChatStream({
    onConversation: (id) => setConversationId(id),
  })
  const scrollRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' })
  }, [messages, streaming])

  const submit = async (text?: string) => {
    const value = (text ?? input).trim()
    if (!value || streaming) return
    setInput('')
    await send({ conversationId, message: value, mode })
    router.refresh()
  }

  if (!open) return null

  return (
    <>
      <button className="fixed inset-0 z-40 bg-black/40 backdrop-blur-[2px] xl:hidden" onClick={() => setOpen(false)} aria-label="Close assistant" />
      <motion.aside
        initial={{ x: 400, opacity: 0 }}
        animate={{ x: 0, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 320, damping: 32 }}
        className="fixed right-0 top-0 z-50 flex h-full w-full max-w-[420px] flex-col border-l border-[rgb(var(--border)/0.12)] bg-[rgb(var(--background)/0.97)] backdrop-blur-xl"
        aria-label="NEXUS Intelligence panel"
      >
        <header className="flex items-center gap-2 border-b border-[rgb(var(--border)/0.1)] px-4 py-3">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-[rgb(var(--accent))] to-[rgb(var(--accent-2))] text-white">
            <Sparkles className="h-4 w-4" />
          </span>
          <div className="flex-1">
            <p className="text-[13px] font-semibold">NEXUS Intelligence</p>
            <p className="text-[10.5px] text-[rgb(var(--muted-foreground))]">
              {mode === 'local' ? 'Offline rules engine' : aiConfigured ? 'AI provider connected' : 'AI provider not configured'}
            </p>
          </div>
          <Button variant="ghost" size="icon-sm" onClick={() => setOpen(false)} aria-label="Close assistant panel">
            <X className="h-4 w-4" />
          </Button>
        </header>

        {!aiConfigured && (
          <div className="border-b border-[rgb(var(--warning)/0.25)] bg-[rgb(var(--warning)/0.08)] px-4 py-2 text-[11.5px] leading-relaxed text-[rgb(var(--warning))]">
            No AI provider is configured. Answers come from a deterministic rules engine using your real workspace data — they are not LLM output.
          </div>
        )}

        <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
          {messages.length === 0 ? (
            <div className="space-y-3">
              <p className="text-[13px] leading-relaxed text-[rgb(var(--muted-foreground))]">
                Hi {userName.split(' ')[0]}, ask about today&apos;s priorities, your schedule, or what is at risk. I only use data from your workspace.
              </p>
              <div className="grid gap-1.5">
                {PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    onClick={() => submit(prompt)}
                    className="rounded-lg border border-[rgb(var(--border)/0.12)] px-3 py-2 text-left text-[12.5px] text-[rgb(var(--muted-foreground))] transition-colors hover:border-[rgb(var(--accent)/0.35)] hover:text-[rgb(var(--foreground))]"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((message, index) => (
              <div key={index} className={cn('flex gap-2', message.role === 'user' ? 'justify-end' : 'justify-start')}>
                {message.role === 'assistant' && (
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[rgb(var(--accent)/0.16)] text-[rgb(var(--accent))]">
                    <Bot className="h-3.5 w-3.5" />
                  </span>
                )}
                <div
                  className={cn(
                    'max-w-[85%] rounded-xl px-3 py-2 text-[12.5px] leading-relaxed',
                    message.role === 'user'
                      ? 'bg-[rgb(var(--accent))] text-white'
                      : 'border border-[rgb(var(--border)/0.12)] bg-[rgb(var(--card)/0.8)]',
                  )}
                >
                  {message.role === 'assistant' ? (
                    message.content ? (
                      <Markdown content={message.content} className="prose-nexus text-[12.5px]" />
                    ) : streaming ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-[rgb(var(--muted-foreground))]" />
                    ) : null
                  ) : (
                    message.content
                  )}
                  {message.error && <p className="mt-1 text-[11px] text-[rgb(var(--error))]">{message.error}</p>}
                </div>
              </div>
            ))
          )}

          {error && (
            <div className="rounded-lg border border-[rgb(var(--error)/0.3)] bg-[rgb(var(--error)/0.08)] p-3 text-[12px] text-[rgb(var(--error))]">
              <p>{error.message}</p>
              {error.code === 'AI_NOT_CONFIGURED' && (
                <Button size="sm" variant="secondary" className="mt-2" onClick={() => { setMode('local'); void submit(messages.filter((m) => m.role === 'user').at(-1)?.content) }}>
                  Use offline rules engine
                </Button>
              )}
            </div>
          )}
        </div>

        <footer className="space-y-2 border-t border-[rgb(var(--border)/0.1)] p-3">
          <div className="flex items-center justify-between">
            <Badge variant={mode === 'local' ? 'secondary' : 'violet'}>{mode === 'local' ? 'Rules engine' : 'AI provider'}</Badge>
            <Link href="/assistant" className="inline-flex items-center gap-1 text-[11px] text-[rgb(var(--muted-foreground))] hover:text-[rgb(var(--foreground))]">
              Full assistant <ArrowUpRight className="h-3 w-3" />
            </Link>
          </div>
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
              placeholder="Ask NEXUS…"
              className="min-h-[44px] resize-none text-[13px]"
              rows={1}
            />
            {streaming ? (
              <Button size="icon" variant="secondary" onClick={stop} aria-label="Stop generating">
                <Square className="h-3.5 w-3.5" />
              </Button>
            ) : (
              <Button size="icon" onClick={() => submit()} disabled={!input.trim()} aria-label="Send message">
                <Send className="h-4 w-4" />
              </Button>
            )}
          </div>
          {messages.length > 0 && (
            <button onClick={() => { reset(); setConversationId(null) }} className="text-[10.5px] text-[rgb(var(--muted-foreground))] hover:text-[rgb(var(--foreground))]">
              Start a new thread
            </button>
          )}
        </footer>
      </motion.aside>
    </>
  )
}
