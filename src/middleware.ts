import { NextResponse, type NextRequest } from 'next/server'

const PROTECTED_PREFIXES = [
  '/overview',
  '/tasks',
  '/projects',
  '/assistant',
  '/calendar',
  '/notes',
  '/goals',
  '/analytics',
  '/automations',
  '/settings',
  '/notifications',
]

// /reset-password stays reachable while signed in (users often open the link
// from their inbox on a device that already has a session).
const AUTH_PAGES = ['/login', '/register', '/forgot-password']

/**
 * Edge guard: shapes traffic before it reaches a page. Authorisation itself is
 * always re-verified server-side against the database (see lib/auth/session).
 */
export function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl
  const hasSession = Boolean(request.cookies.get('nexus_session')?.value)

  if (PROTECTED_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)) && !hasSession) {
    const url = request.nextUrl.clone()
    url.pathname = '/login'
    url.search = `?next=${encodeURIComponent(pathname + search)}`
    return NextResponse.redirect(url)
  }

  if (AUTH_PAGES.includes(pathname) && hasSession) {
    const url = request.nextUrl.clone()
    url.pathname = '/overview'
    url.search = ''
    return NextResponse.redirect(url)
  }

  return NextResponse.next()
}

export const config = {
  matcher: ['/((?!api|_next/static|_next/image|favicon.ico|.*\\.png$|.*\\.svg$).*)'],
}
