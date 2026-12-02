import { NextResponse, type NextRequest } from 'next/server'
import { isLocalWorkspaceEnabled, localRequestAllowed } from './lib/local/access'
import { createContentSecurityPolicy } from './lib/security/csp'
import { updateSession } from './lib/supabase/proxy'

export async function proxy(request: NextRequest) {
  const nonce = crypto.randomUUID().replaceAll('-', '')
  const contentSecurityPolicy = createContentSecurityPolicy(nonce)
  const requestHeaders = new Headers(request.headers)
  requestHeaders.set('x-nonce', nonce)
  requestHeaders.set('Content-Security-Policy', contentSecurityPolicy)

  const path = request.nextUrl.pathname
  if (path === '/local' || path.startsWith('/local/') || path === '/api/local' || path.startsWith('/api/local/')) {
    if (!localRequestAllowed(request.headers)) return new NextResponse(null,{status:404})
    const response = NextResponse.next({request:{headers:requestHeaders}})
    response.headers.set('Content-Security-Policy',contentSecurityPolicy)
    response.headers.set('Cache-Control','no-store')
    return response
  }
  if (path === '/' && isLocalWorkspaceEnabled() && localRequestAllowed(request.headers)) {
    return NextResponse.redirect(new URL('/local',request.url))
  }
  const response = await updateSession(request, requestHeaders)
  response.headers.set('Content-Security-Policy', contentSecurityPolicy)
  return response
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|icon.svg|sw.js|manifest.webmanifest|api/health).*)'],
}
