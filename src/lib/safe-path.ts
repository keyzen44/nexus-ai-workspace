/**
 * Only allow same-origin, absolute-path redirects. Rejects protocol-relative
 * (`//evil.com`), backslash tricks (`/\evil.com`) and absolute URLs so the
 * `?next=` parameter can never be used as an open redirect.
 */
export function safeNextPath(value: string | null | undefined, fallback = '/overview') {
  if (!value) return fallback
  if (!value.startsWith('/') || value.includes('\\')) return fallback
  try {
    // Resolve against a fixed origin to normalise dot segments and detect
    // tricks like `/ok/../..//evil`, which browsers resolve to `//evil`.
    const base = 'https://nexus.invalid'
    const url = new URL(value, base)
    if (url.origin !== base) return fallback
    if (!url.pathname.startsWith('/') || url.pathname.startsWith('//')) return fallback
    return `${url.pathname}${url.search}${url.hash}`
  } catch {
    return fallback
  }
}

/** Constant-time string comparison for shared secrets of unknown length. */
