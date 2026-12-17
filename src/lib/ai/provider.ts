import { AiNotConfiguredError, serverEnv } from '@/lib/env'

export type ChatMessage = { role: 'system' | 'user' | 'assistant'; content: string }

export type ProviderConfig = { apiKey: string; baseUrl: string; model: string }

export function getProviderConfig(): ProviderConfig | null {
  const apiKey = serverEnv.ai.apiKey
  if (!apiKey) return null
  return { apiKey, baseUrl: serverEnv.ai.baseUrl, model: serverEnv.ai.model }
}

export function isAiConfigured() {
  return Boolean(serverEnv.ai.apiKey)
}

/**
 * Client-safe description of the AI configuration. The base URL is
 * deliberately omitted: internal endpoint hosts are not browser information.
 */
export type AiProviderInfo = {
  configured: boolean
  model: string
}

export function aiProviderInfo(): AiProviderInfo {
  return {
    configured: isAiConfigured(),
    model: serverEnv.ai.model,
  }
}

type RequestOptions = { temperature?: number; maxTokens?: number; model?: string; signal?: AbortSignal }

async function request(path: string, body: unknown, signal?: AbortSignal) {
  const config = getProviderConfig()
  if (!config) throw new AiNotConfiguredError()
  const response = await fetch(`${config.baseUrl}${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${config.apiKey}`,
    },
    body: JSON.stringify(body),
    signal,
  })
  if (!response.ok) {
    // Drain the body without exposing provider internals (which can echo the
    // prompt or deployment details) to the browser.
    await response.text().catch(() => '')
    console.error('[ai] provider request failed with status', response.status)
    const message = response.status === 401 || response.status === 403
      ? 'The AI provider rejected the configured credentials. Check AI_API_KEY.'
      : `The AI provider returned an error (status ${response.status}). Please try again.`
    throw new Error(message)
  }
  return response
}

/** Streams assistant text deltas from an OpenAI-compatible chat completions endpoint. */
export async function* streamChat(messages: ChatMessage[], options: RequestOptions = {}): AsyncGenerator<string> {
  const config = getProviderConfig()
  if (!config) throw new AiNotConfiguredError()

  const response = await request(
    '/chat/completions',
    {
      model: options.model ?? config.model,
      messages,
      stream: true,
      temperature: options.temperature ?? 0.6,
      ...(options.maxTokens ? { max_tokens: options.maxTokens } : {}),
    },
    options.signal,
  )

  if (!response.body) throw new Error('AI provider returned an empty stream.')

  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''

  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    const lines = buffer.split('\n')
    buffer = lines.pop() ?? ''
    for (const line of lines) {
      const trimmed = line.trim()
      if (!trimmed.startsWith('data:')) continue
      const data = trimmed.slice(5).trim()
      if (data === '[DONE]') return
      try {
        const parsed = JSON.parse(data) as { choices?: { delta?: { content?: string } }[] }
        const delta = parsed.choices?.[0]?.delta?.content
        if (delta) yield delta
      } catch {
        // Ignore keep-alive / malformed chunks rather than failing the stream.
      }
    }
  }
}

export async function completeChat(messages: ChatMessage[], options: RequestOptions = {}): Promise<string> {
  const config = getProviderConfig()
  if (!config) throw new AiNotConfiguredError()
  const response = await request('/chat/completions', {
    model: options.model ?? config.model,
    messages,
    stream: false,
    temperature: options.temperature ?? 0.4,
    ...(options.maxTokens ? { max_tokens: options.maxTokens } : {}),
  })
  const data = (await response.json()) as { choices?: { message?: { content?: string } }[] }
  return data.choices?.[0]?.message?.content?.trim() ?? ''
}

/** Requests structured JSON and validates it with the provided schema. */
export async function completeJson<T>(
  messages: ChatMessage[],
  parse: (value: unknown) => T,
  options: RequestOptions = {},
): Promise<T> {
  const raw = await completeChat(
    [
      ...messages,
      {
        role: 'system' as const,
        content:
          'Return ONLY a single valid JSON object. No markdown fences, no commentary, no trailing text. Use ISO 8601 dates.',
      },
    ],
    { temperature: 0.2, ...options },
  )

  const cleaned = raw
    .replace(/^\s*```(?:json)?/i, '')
    .replace(/```\s*$/, '')
    .trim()
  const start = cleaned.indexOf('{')
  const end = cleaned.lastIndexOf('}')
  if (start === -1 || end === -1) throw new Error('The AI response was not valid JSON.')
  return parse(JSON.parse(cleaned.slice(start, end + 1)))
}
