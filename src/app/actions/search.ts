'use server'

import { rateLimit } from '@/lib/rate-limit'
import { recordSearch, recentSearches, searchWorkspace } from '@/lib/services/search'
import { searchQuerySchema } from '@/lib/validation/workspace'
import { ok, withUser } from './helpers'

export async function searchAction(query: string) {
  return withUser(async (user) => {
    rateLimit(`search:${user.id}`, 120, 60_000)
    const parsed = searchQuerySchema.safeParse(query)
    if (!parsed.success) return ok({ results: [], recent: [] })
    const results = await searchWorkspace(user.id, parsed.data)
    if (results.length > 0) await recordSearch(user.id, parsed.data)
    const recent = await recentSearches(user.id)
    return ok({ results, recent })
  })
}

export async function recentSearchesAction() {
  return withUser(async (user) => ok({ recent: await recentSearches(user.id) }))
}
