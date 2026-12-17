import { NextResponse } from 'next/server'
import { and, asc, desc, eq } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '@/lib/db'
import { chatMessages, conversations } from '@/lib/db/schema'
import { getCurrentUser, getSettings } from '@/lib/auth/session'
import { rateLimit } from '@/lib/rate-limit'
import { RateLimitError } from '@/lib/env'
import { answerWithoutProvider, assistantSystemPrompt, buildWorkspaceContext } from '@/lib/ai/features'
import { isAiConfigured, streamChat, getProviderConfig, type ChatMessage } from '@/lib/ai/provider'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const bodySchema = z.object({
  conversationId: z.string().min(1).optional(),
  message: z.string().trim().min(1, 'Type a message first.').max(4_000),
  mode: z.enum(['auto', 'local']).default('auto'),
  regenerate: z.boolean().optional(),
})

function sse(event: Record<string, unknown>) {
  return `data: ${JSON.stringify(event)}\n\n`
}

export async function POST(request: Request) {
  const user = await getCurrentUser()
  if (!user) {
    return NextResponse.json({ error: 'You must be signed in.', code: 'UNAUTHORIZED' }, { status: 401 })
  }

  let payload: z.infer<typeof bodySchema>
  try {
    payload = bodySchema.parse(await request.json())
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof z.ZodError ? error.issues[0].message : 'Invalid request.', code: 'INVALID_INPUT' },
      { status: 400 },
    )
  }

  try {
    rateLimit(`chat:${user.id}`, 40, 60 * 60_000)
  } catch (error) {
    if (error instanceof RateLimitError) {
      return NextResponse.json({ error: error.message, code: 'RATE_LIMITED' }, { status: 429 })
    }
    throw error
  }

  const useLocal = payload.mode === 'local'
  if (!useLocal && !isAiConfigured()) {
    return NextResponse.json(
      {
        error:
          'NEXUS Intelligence needs an AI provider. Set AI_API_KEY (OpenAI-compatible) in your environment, then reload. You can keep working with the offline rules engine in the meantime.',
        code: 'AI_NOT_CONFIGURED',
      },
      { status: 503 },
    )
  }

  // Resolve or create the conversation (always scoped to the authenticated user).
  let conversationId = payload.conversationId
  if (conversationId) {
    const [existing] = await db
      .select({ id: conversations.id })
      .from(conversations)
      .where(and(eq(conversations.id, conversationId), eq(conversations.userId, user.id)))
      .limit(1)
    if (!existing) {
      return NextResponse.json({ error: 'Conversation not found.', code: 'NOT_FOUND' }, { status: 404 })
    }
  } else {
    const [created] = await db
      .insert(conversations)
      .values({ userId: user.id, title: payload.message.slice(0, 60) })
      .returning({ id: conversations.id })
    conversationId = created.id
  }

  const conversationKey = conversationId
  const settings = await getSettings(user.id)

  if (payload.regenerate) {
    // Drop the last assistant message so the regenerated answer replaces it.
    const [last] = await db
      .select({ id: chatMessages.id, role: chatMessages.role })
      .from(chatMessages)
      .where(eq(chatMessages.conversationId, conversationKey))
      .orderBy(desc(chatMessages.createdAt))
      .limit(1)
    if (last?.role === 'ASSISTANT') {
      await db.delete(chatMessages).where(eq(chatMessages.id, last.id))
    }
  } else {
    await db.insert(chatMessages).values({
      conversationId: conversationKey,
      role: 'USER',
      content: payload.message,
    })
  }

  const history = await db
    .select({ role: chatMessages.role, content: chatMessages.content })
    .from(chatMessages)
    .where(eq(chatMessages.conversationId, conversationKey))
    .orderBy(asc(chatMessages.createdAt))

  const context = await buildWorkspaceContext(user.id, settings?.aiDataAccess !== false)
  const systemPrompt = assistantSystemPrompt(context, { tone: settings?.aiTone, verbosity: settings?.aiVerbosity })

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const encoder = new TextEncoder()
      const send = (event: Record<string, unknown>) => controller.enqueue(encoder.encode(sse(event)))
      let full = ''
      let model: string | null = null

      try {
        send({ type: 'meta', conversationId: conversationKey })

        if (useLocal) {
          const answer = await answerWithoutProvider(user.id, payload.message)
          // Stream in small chunks so the UI feels the same as an LLM response.
          const chunks = answer.content.match(/[\s\S]{1,48}/g) ?? []
          for (const chunk of chunks) {
            full += chunk
            send({ type: 'delta', text: chunk })
            await new Promise((resolve) => setTimeout(resolve, 8))
          }
          model = 'rules-engine'
        } else {
          const messages: ChatMessage[] = [
            { role: 'system', content: systemPrompt },
            ...history
              .filter((message) => message.role !== 'SYSTEM')
              .slice(-20)
              .map((message) => ({
                role: message.role === 'ASSISTANT' ? ('assistant' as const) : ('user' as const),
                content: message.content,
              })),
          ]
          model = getProviderConfig()?.model ?? null
          for await (const delta of streamChat(messages, { temperature: 0.6, maxTokens: 1200 })) {
            full += delta
            send({ type: 'delta', text: delta })
          }
        }

        if (full.trim()) {
          await db.insert(chatMessages).values({
            conversationId: conversationKey,
            role: 'ASSISTANT',
            content: full,
            model,
          })
          await db
            .update(conversations)
            .set({ updatedAt: new Date() })
            .where(eq(conversations.id, conversationKey))
        }
        send({ type: 'done', model, source: useLocal ? 'rules' : 'ai' })
      } catch (error) {
        const message = error instanceof Error ? error.message : 'The AI request failed.'
        if (full.trim()) {
          await db.insert(chatMessages).values({
            conversationId: conversationKey,
            role: 'ASSISTANT',
            content: full,
            model,
            error: message,
          })
        }
        send({ type: 'error', message })
      } finally {
        controller.close()
      }
    },
  })

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  })
}
