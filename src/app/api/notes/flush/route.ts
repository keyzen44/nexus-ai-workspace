import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getCurrentUser } from '@/lib/auth/session'
import { updateNote } from '@/lib/services/notes'
import { exceedsBodyLimit, isSameOriginRequest } from '@/lib/security'

export const runtime = 'nodejs'

const flushSchema = z.object({
  noteId: z.string().min(1).max(64),
  title: z.string().max(160).optional(),
  content: z.string().max(500_000).optional(),
  plainText: z.string().max(200_000).optional(),
})

/** Best-effort save used by the editor's unload handler. */
export async function POST(request: Request) {
  if (!isSameOriginRequest(request, true)) {
    return NextResponse.json({ ok: false, error: 'Cross-origin request rejected.' }, { status: 403 })
  }
  if (exceedsBodyLimit(request, 900_000)) {
    return NextResponse.json({ ok: false, error: 'Note is too large to autosave.' }, { status: 413 })
  }
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ ok: false }, { status: 401 })

  let body: z.infer<typeof flushSchema>
  try {
    body = flushSchema.parse(await request.json())
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid payload.' }, { status: 400 })
  }

  try {
    // updateNote re-verifies ownership of the note and its folder/project links.
    await updateNote(user.id, body.noteId, {
      title: body.title ?? 'Untitled note',
      content: body.content ?? '',
      plainText: body.plainText ?? '',
    })
    return NextResponse.json({ ok: true })
  } catch {
    return NextResponse.json({ ok: false }, { status: 404 })
  }
}
