'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

export type StreamMessage = { role: 'user' | 'assistant'; content: string; error?: string | null; source?: 'ai' | 'rules' }

type SendOptions = {
  conversationId?: string | null
  message: string
  mode?: 'auto' | 'local'
  regenerate?: boolean
}

/**
 * Streams NEXUS Intelligence responses (SSE over fetch). Returns structured
 * errors instead of pretending the assistant answered.
 */
export function useChatStream(options: { onConversation?: (id: string) => void } = {}) {
  const [messages, setMessages] = useState<StreamMessage[]>([])
  const [streaming, setStreaming] = useState(false)
  const [error, setError] = useState<{ message: string; code?: string } | null>(null)
  const abortRef = useRef<AbortController | null>(null)

  const send = useCallback(
    async ({ conversationId, message, mode = 'auto', regenerate = false }: SendOptions) => {
      setError(null)
      setStreaming(true)
      setMessages((prev) => [
        ...prev,
        ...(regenerate ? [] : [{ role: 'user' as const, content: message }]),
        { role: 'assistant' as const, content: '' },
      ])

      const controller = new AbortController()
      abortRef.current = controller

      const updateLast = (updater: (current: StreamMessage) => StreamMessage) => {
        setMessages((prev) => {
          const copy = [...prev]
          const lastIndex = copy.length - 1
          if (lastIndex >= 0) copy[lastIndex] = updater(copy[lastIndex])
          return copy
        })
      }

      try {
        const response = await fetch('/api/ai/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ conversationId, message, mode, regenerate }),
          signal: controller.signal,
        })

        if (!response.ok) {
          const data = (await response.json().catch(() => ({}))) as { error?: string; code?: string }
          setMessages((prev) => prev.slice(0, -1))
          setError({
            message: data.error ?? `Request failed (${response.status}).`,
            code: data.code,
          })
          return
        }

        if (!response.body) throw new Error('No response stream received.')

        const reader = response.body.getReader()
        const decoder = new TextDecoder()
        let buffer = ''

        while (true) {
          const { done, value } = await reader.read()
          if (done) break
          buffer += decoder.decode(value, { stream: true })
          const events = buffer.split('\n\n')
          buffer = events.pop() ?? ''
          for (const event of events) {
            const line = event.trim()
            if (!line.startsWith('data:')) continue
            let payload:
              | { type: 'meta'; conversationId: string }
              | { type: 'delta'; text: string }
              | { type: 'done'; source?: 'ai' | 'rules' }
              | { type: 'error'; message: string }
            try {
              payload = JSON.parse(line.slice(5).trim())
            } catch {
              continue // ignore malformed keep-alive frames
            }
            if (payload.type === 'meta') options.onConversation?.(payload.conversationId)
            if (payload.type === 'delta') updateLast((current) => ({ ...current, content: current.content + payload.text }))
            if (payload.type === 'done') updateLast((current) => ({ ...current, source: payload.source ?? 'ai' }))
            if (payload.type === 'error') {
              updateLast((current) => ({ ...current, error: payload.message }))
              setError({ message: payload.message })
            }
          }
        }
      } catch (streamError) {
        if ((streamError as Error).name !== 'AbortError') {
          setError({ message: streamError instanceof Error ? streamError.message : 'Streaming failed.' })
        }
      } finally {
        setStreaming(false)
        abortRef.current = null
      }
    },
    [options],
  )

  // Abort an in-flight stream if the component unmounts.
  useEffect(() => () => abortRef.current?.abort(), [])

  const stop = useCallback(() => {
    abortRef.current?.abort()
    setStreaming(false)
  }, [])

  const reset = useCallback(() => {
    setMessages([])
    setError(null)
  }, [])

  return { messages, setMessages, streaming, error, setError, send, stop, reset }
}
