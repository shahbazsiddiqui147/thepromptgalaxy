// Shared response handling for /api/v1: JSON, caching, ETag, errors, CORS and a
// basic per-IP rate limit. No framework imports, so it can be tested on its own.
import { createHash } from 'node:crypto'

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message)
  }
}

const CACHE_CONTROL = 'public, max-age=60, s-maxage=300, stale-while-revalidate=600'
const CORS = { 'Access-Control-Allow-Origin': '*' }
const WINDOW_MS = 60_000
const MAX_TRACKED_CLIENTS = 10_000

const hits = new Map<string, { count: number; resetsAt: number }>()

/**
 * The proxy in front of the app appends the real peer address to
 * X-Forwarded-For, so only the last entry can be trusted. Behind Cloudflare that
 * is a Cloudflare address; set TRUST_CF_CONNECTING_IP=true only once the proxy
 * is on, otherwise anyone could forge the header.
 */
export function clientKey(headers: Headers): string {
  if (process.env.TRUST_CF_CONNECTING_IP === 'true') {
    const cloudflare = headers.get('cf-connecting-ip')
    if (cloudflare) return cloudflare.trim()
  }
  return headers.get('x-forwarded-for')?.split(',').pop()?.trim() || 'unknown'
}

/** Returns the seconds to wait when the client is over the limit, otherwise 0. */
export function rateLimit(key: string, now = Date.now()): number {
  const limit = Number(process.env.API_RATE_LIMIT_PER_MINUTE) || 300
  let entry = hits.get(key)
  if (!entry || entry.resetsAt <= now) {
    if (hits.size >= MAX_TRACKED_CLIENTS) {
      for (const [other, value] of hits) if (value.resetsAt <= now) hits.delete(other)
      if (hits.size >= MAX_TRACKED_CLIENTS) hits.clear()
    }
    entry = { count: 0, resetsAt: now + WINDOW_MS }
    hits.set(key, entry)
  }
  entry.count += 1
  return entry.count > limit ? Math.ceil((entry.resetsAt - now) / 1000) : 0
}

function errorResponse(status: number, code: string, message: string, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify({ error: { code, message } }), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...CORS, ...extra },
  })
}

export function jsonResponse(request: Request, body: unknown): Response {
  const text = JSON.stringify(body)
  const etag = `"${createHash('sha1').update(text).digest('base64url')}"`
  const headers = { ETag: etag, 'Cache-Control': CACHE_CONTROL, ...CORS }
  const seen = request.headers.get('if-none-match')
  // Proxies that compress may turn a strong validator into a weak one (W/"...").
  if (seen?.split(',').some((value) => value.trim().replace(/^W\//, '') === etag)) {
    return new Response(null, { status: 304, headers })
  }
  return new Response(text, { headers: { 'Content-Type': 'application/json; charset=utf-8', ...headers } })
}

/** Wraps a GET handler. The handler returns the response body; errors become the v1 error shape. */
export async function respond(request: Request, handler: (url: URL) => Promise<unknown>): Promise<Response> {
  const wait = rateLimit(clientKey(request.headers))
  if (wait) {
    return errorResponse(429, 'rate_limited', 'Too many requests. Try again shortly.', { 'Retry-After': String(wait) })
  }
  try {
    return jsonResponse(request, await handler(new URL(request.url)))
  } catch (error) {
    if (error instanceof ApiError) return errorResponse(error.status, error.code, error.message)
    console.error('api/v1 request failed', error)
    return errorResponse(500, 'internal_error', 'Something went wrong.')
  }
}
