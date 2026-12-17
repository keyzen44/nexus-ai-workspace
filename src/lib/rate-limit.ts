import { RateLimitError } from '@/lib/env'

type Bucket = { count: number; resetAt: number }

const buckets = new Map<string, Bucket>()

/**
 * Fixed-window, in-memory rate limiter. Single-process deployments get exact
 * enforcement; multi-instance deployments should back this with Redis while
 * keeping identical limits. Fails closed on abuse, open on normal traffic.
 */
export function rateLimit(key: string, limit: number, windowMs: number) {
  const now = Date.now()
  const bucket = buckets.get(key)

  if (buckets.size > 5_000) {
    for (const [k, b] of buckets) if (b.resetAt <= now) buckets.delete(k)
  }

  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs })
    return { remaining: limit - 1, resetAt: now + windowMs }
  }

  bucket.count += 1
  if (bucket.count > limit) {
    throw new RateLimitError(
      `Too many requests. Try again in ${Math.max(1, Math.ceil((bucket.resetAt - now) / 1000))}s.`,
    )
  }
  return { remaining: limit - bucket.count, resetAt: bucket.resetAt }
}

export function resetRateLimits() {
  buckets.clear()
}
