// Next.js 16's name for middleware. All it does is report crawler visits to Flowetra.

import { NextResponse, type NextFetchEvent, type NextRequest } from 'next/server'
import { botHitPayload, sendBotHit } from '@/lib/analytics/bot-hit'
import { analyticsConfig } from '@/lib/analytics/config'

export function proxy(request: NextRequest, event: NextFetchEvent) {
  const hit = botHitPayload(analyticsConfig().flowetraKey, request.nextUrl.pathname + request.nextUrl.search, request.headers)
  // waitUntil: the response goes out now and the report finishes on its own.
  if (hit) event.waitUntil(sendBotHit(hit))
  return NextResponse.next()
}

export const config = {
  // Public addresses only: not the admin, the dashboard, the API or build files.
  matcher: ['/((?!_next/static|_next/image|favicon\\.ico|(?:admin|dashboard|api)(?:/|$)).*)'],
}
