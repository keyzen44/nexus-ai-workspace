import { NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth/session'
import { rateLimit } from '@/lib/rate-limit'
import { recordSearch, searchWorkspace } from '@/lib/services/search'
import { searchQuerySchema } from '@/lib/validation/workspace'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const url = new URL(request.url)
  const parsed = searchQuerySchema.safeParse(url.searchParams.get('q') ?? '')
  if (!parsed.success) return NextResponse.json({ results: [] })

  try {
    rateLimit(`search-api:${user.id}`, 120, 60_000)
  } catch {
    return NextResponse.json({ error: 'Too many searches. Slow down.' }, { status: 429 })
  }

  const results = await searchWorkspace(user.id, parsed.data)
  if (results.length > 0) await recordSearch(user.id, parsed.data)
  return NextResponse.json({ results })
}
