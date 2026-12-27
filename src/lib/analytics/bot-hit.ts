// Tells Flowetra when a known crawler asks for a page. Crawlers do not run the browser tracker.
// Only requests whose User-Agent matches are sent, so visitors' addresses never leave this server.

import { FLOWETRA_ORIGIN } from './config'

// The crawlers Flowetra records (its lib/tracking/bots.ts). It ignores any other User-Agent.
const BOT_RE =
  /Applebot-Extended|Applebot|ChatGPT-User|OAI-SearchBot|GPTBot|Claude-SearchBot|Claude-User|ClaudeBot|anthropic-ai|Perplexity-User|PerplexityBot|Google-CloudVertexBot|GoogleOther|Googlebot|bingbot|CCBot|Bytespider|Amazonbot|Meta-ExternalFetcher|Meta-ExternalAgent|DuckAssistBot|DuckDuckBot|YouBot|cohere-ai|cohere-training-data-crawler|MistralAI-User|AI2Bot|Diffbot|ImagesiftBot|Timpibot|PetalBot/i

export type BotHit = { siteKey: string; path: string; userAgent: string; ip: string }

export function botHitPayload(siteKey: string | null, path: string, headers: Headers): BotHit | null {
  const userAgent = headers.get('user-agent') || ''
  if (!siteKey || !BOT_RE.test(userAgent)) return null
  // Traefik (Coolify's proxy) sets these from the connecting address.
  const ip = (headers.get('x-forwarded-for') || headers.get('x-real-ip') || '').split(',')[0].trim()
  // The collector refuses bodies over 4096 bytes and fields longer than these.
  return { siteKey, path: path.slice(0, 2048), userAgent: userAgent.slice(0, 1024), ip: ip.slice(0, 128) }
}

/** Never rejects: a slow or missing collector must not affect the page. */
export async function sendBotHit(hit: BotHit, send: typeof fetch = fetch): Promise<void> {
  try {
    await send(`${FLOWETRA_ORIGIN}/api/bot-hit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(hit),
      signal: AbortSignal.timeout(3000),
    })
  } catch {
    // Losing a crawler hit is fine.
  }
}
