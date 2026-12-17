import { timingSafeEqual } from 'node:crypto'

export function timingSafeEqualString(a: string, b: string) {
  const left = Buffer.from(a)
  const right = Buffer.from(b)
  if (left.length !== right.length) {
    // Still perform a comparison to keep the timing profile close.
    timingSafeEqual(left, left)
    return false
  }
  return timingSafeEqual(left, right)
}

const HTML_ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
}

/** Escapes a value for safe interpolation into HTML (emails, HTML strings). */
export function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (char) => HTML_ESCAPES[char] ?? char)
}

/**
 * Defense-in-depth CSRF check for cookie-authenticated route handlers.
 * Browsers always send Origin on cross-origin POSTs; if the header is present
 * and does not match the request origin, the request is rejected.
 */
export function isSameOriginRequest(request: Request, requireExplicitOrigin = false) {
  const origin = request.headers.get('origin')
  if (!origin) {
    // Cron/CLI callers don't send Origin. Session-authenticated, state-changing
    // endpoints pass requireExplicitOrigin so a cookie-bearing request cannot
    // act without proof it came from the app's own page.
    if (requireExplicitOrigin) {
      const referer = request.headers.get('referer')
      if (!referer) return false
      try {
        return new URL(referer).origin === new URL(request.url).origin
      } catch {
        return false
      }
    }
    return true
  }
  try {
    const originUrl = new URL(origin)
    // Prefer the Host header: behind a proxy/dev server `request.url` can carry
    // a different hostname than the browser used (localhost vs 127.0.0.1).
    const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host')
    const proto = request.headers.get('x-forwarded-proto') ?? new URL(request.url).protocol.replace(':', '')
    if (host) return originUrl.host === host && originUrl.protocol === `${proto}:`
    return originUrl.origin === new URL(request.url).origin
  } catch {
    return false
  }
}

/** Rejects oversized request bodies early (defence-in-depth against parser DoS). */
export function exceedsBodyLimit(request: Request, maxBytes: number) {
  const declared = Number(request.headers.get('content-length') ?? '0')
  return Number.isFinite(declared) && declared > maxBytes
}
