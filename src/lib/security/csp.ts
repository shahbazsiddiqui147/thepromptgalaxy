/**
 * What a page may load. Next.js and React write inline scripts and styles, and a
 * nonce would force every page to render per request, so inline is allowed and
 * the sources are what is restricted.
 *
 * A new tag added in Google Tag Manager that loads from another company will be
 * blocked until its address is listed here.
 */
import { FLOWETRA_ORIGIN } from '../analytics/config'

type Env = Record<string, string | undefined>

function origin(url: string | undefined): string | null {
  try {
    return url ? new URL(url).origin : null
  } catch {
    return null
  }
}

const GTM = 'https://*.googletagmanager.com'
const GA = 'https://*.google-analytics.com https://*.analytics.google.com'

export function contentSecurityPolicy(env: Env = process.env): string {
  const media = origin(env.MEDIA_BASE_URL)
  // The development server rebuilds pages with eval. Production never needs it.
  const dev = env.NODE_ENV === 'development' ? " 'unsafe-eval'" : ''
  return [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline'${dev} ${GTM} ${FLOWETRA_ORIGIN}`,
    "style-src 'self' 'unsafe-inline'",
    ["img-src 'self' data: blob:", media, GA, GTM].filter(Boolean).join(' '),
    "font-src 'self'",
    `connect-src 'self' ${FLOWETRA_ORIGIN} ${GA} ${GTM}`,
    'frame-src https://www.googletagmanager.com',
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'self'",
  ].join('; ')
}
