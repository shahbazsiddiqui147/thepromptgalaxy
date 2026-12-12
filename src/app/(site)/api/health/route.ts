// Liveness probe for the container platform. It must stay cheap and must never touch
// the database, so a database outage does not make the platform restart a healthy app.
// Note: next.config.ts sets trailingSlash: true, so probe /api/health/ (with the slash).
export const dynamic = 'force-dynamic'

export function GET() {
  return Response.json({ status: 'ok' }, { headers: { 'Cache-Control': 'no-store' } })
}
