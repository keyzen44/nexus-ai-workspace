import { NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth/session'
import { updateNote } from '@/lib/services/notes'

export const runtime = 'nodejs'

/** Best-effort save used by the editor's unload handler. */
export async function POST(request: Request) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ ok: false }, { status: 401 })
  try {
    const body = (await request.json()) as { noteId?: string; title?: string; content?: string; plainText?: string }
    if (!body.noteId) return NextResponse.json({ ok: false }, { status: 400 })
    await updateNote(user.id, body.noteId, {
      title: (body.title ?? 'Untitled note').slice(0, 160),
      content: (body.content ?? '').slice(0, 500_000),
      plainText: (body.plainText ?? '').slice(0, 200_000),
    })
    return NextResponse.json({ ok: true })
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 })
  }
}
