/** Cross-site request guard for route handlers: the Origin header must name this site. */
export function isSameOrigin(headers: Headers): boolean {
  const origin = headers.get('origin')
  if (!origin) return false
  let host: string
  try {
    host = new URL(origin).host
  } catch {
    return false
  }
  // Behind a proxy the public name may arrive as X-Forwarded-Host.
  return host === headers.get('x-forwarded-host')?.split(',')[0].trim() || host === headers.get('host')
}
