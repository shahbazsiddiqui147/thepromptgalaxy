// Next.js 16's name for middleware. It sets the content security policy, reports crawler
// visits to Flowetra, and on a rehearsal copy of the site (SITE_NOINDEX=true) keeps every
// page out of search engines. The fixed security headers are set in next.config.ts.

import { NextResponse, type NextFetchEvent, type NextRequest } from 'next/server'
import { botHitPayload, sendBotHit } from '@/lib/analytics/bot-hit'
import { analyticsConfig } from '@/lib/analytics/config'
import { contentSecurityPolicy } from '@/lib/security/csp'

const PRIVATE = /^\/(?:admin|dashboard)(?:\/|$)/

export function proxy(request: NextRequest, event: NextFetchEvent) {
  const { pathname, search } = request.nextUrl
  const hit = PRIVATE.test(pathname) ? null : botHitPayload(analyticsConfig().flowetraKey, pathname + search, request.headers)
  // waitUntil: the response goes out now and the report finishes on its own.
  if (hit) event.waitUntil(sendBotHit(hit))
  const response = NextResponse.next()
  response.headers.set('Content-Security-Policy', contentSecurityPolicy())
  if (process.env.SITE_NOINDEX === 'true') response.headers.set('X-Robots-Tag', 'noindex, nofollow')
  return response
}

export const config = {
  // Pages only. API routes get their headers from next.config.ts, and stay out of here
  // because the proxy would cut uploads off at 10 MB.
  matcher: ['/((?!_next/static|_next/image|favicon\\.ico|(?:api|admin/api)(?:/|$)).*)'],
}
