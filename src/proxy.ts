// Next.js 16's name for middleware. It reports crawler visits to Flowetra, and on a
// rehearsal copy of the site (SITE_NOINDEX=true) keeps every page out of search engines.

import { NextResponse, type NextFetchEvent, type NextRequest } from 'next/server'
import { botHitPayload, sendBotHit } from '@/lib/analytics/bot-hit'
import { analyticsConfig } from '@/lib/analytics/config'

export function proxy(request: NextRequest, event: NextFetchEvent) {
  const hit = botHitPayload(analyticsConfig().flowetraKey, request.nextUrl.pathname + request.nextUrl.search, request.headers)
  // waitUntil: the response goes out now and the report finishes on its own.
  if (hit) event.waitUntil(sendBotHit(hit))
  const response = NextResponse.next()
  if (process.env.SITE_NOINDEX === 'true') response.headers.set('X-Robots-Tag', 'noindex, nofollow')
  return response
}

export const config = {
  // Public addresses only: not the admin, the dashboard, the API or build files.
  matcher: ['/((?!_next/static|_next/image|favicon\\.ico|(?:admin|dashboard|api)(?:/|$)).*)'],
}
