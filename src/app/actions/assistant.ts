'use server'

import { revalidatePath } from 'next/cache'
import { and, asc, desc, eq, ilike } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '@/lib/db'
import { chatMessages, conversations } from '@/lib/db/schema'
import { ok, withUser } from './helpers'

export async function createConversationAction(title?: string) {
  return withUser(async (user) => {
    const [row] = await db
      .insert(conversations)
      .values({ userId: user.id, title: (title ?? 'New conversation').slice(0, 120) })
      .returning()
    revalidatePath('/assistant')
    return ok(row)
  })
}

export async function deleteConversationAction(id: string) {
  return withUser(async (user) => {
    await db.delete(conversations).where(and(eq(conversations.id, id), eq(conversations.userId, user.id)))
    revalidatePath('/assistant')
    return ok()
  })
}

export async function renameConversationAction(id: string, title: string) {
  return withUser(async (user) => {
    const parsed = z.string().trim().min(1).max(120).parse(title)
    const [row] = await db
      .update(conversations)
      .set({ title: parsed, updatedAt: new Date() })
      .where(and(eq(conversations.id, id), eq(conversations.userId, user.id)))
      .returning()
    revalidatePath('/assistant')
    return ok(row)
  })
}

export async function listConversationsAction(query?: string) {
  return withUser(async (user) => {
    const rows = await db
      .select({ id: conversations.id, title: conversations.title, updatedAt: conversations.updatedAt })
      .from(conversations)
      .where(
        query
          ? and(eq(conversations.userId, user.id), ilike(conversations.title, `%${query}%`))
          : eq(conversations.userId, user.id),
      )
      .orderBy(desc(conversations.updatedAt))
      .limit(100)
    return ok({ conversations: rows })
  })
}

export type ConversationWithMessages = {
  conversation: {
    id: string
    title: string
    createdAt: string
    updatedAt: string
  } | null
  messages: { id: string; role: string; content: string; createdAt: string }[]
}

export async function getConversationMessagesAction(id: string) {
  return withUser<ConversationWithMessages>(async (user) => {
    const [conversation] = await db
      .select()
      .from(conversations)
      .where(and(eq(conversations.id, id), eq(conversations.userId, user.id)))
      .limit(1)
    if (!conversation) return ok<ConversationWithMessages>({ conversation: null, messages: [] })
    const messages = await db
      .select()
      .from(chatMessages)
      .where(eq(chatMessages.conversationId, id))
      .orderBy(asc(chatMessages.createdAt))
    return ok<ConversationWithMessages>({
      conversation: {
        id: conversation.id,
        title: conversation.title,
        createdAt: conversation.createdAt.toISOString(),
        updatedAt: conversation.updatedAt.toISOString(),
      },
      messages: messages.map((message) => ({
        id: message.id,
        role: message.role,
        content: message.content,
        createdAt: message.createdAt.toISOString(),
      })),
    })
  })
}
