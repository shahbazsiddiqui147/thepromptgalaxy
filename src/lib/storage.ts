// Where uploaded images live: a Cloudflare R2 bucket served from our own media
// domain. Without the R2 variables (local development) files stay on local disk.
import { SITE_URL } from './siteIndex'

const R2_VARS = ['R2_ENDPOINT', 'R2_BUCKET', 'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY'] as const

export type R2Config = { endpoint: string; bucket: string; accessKeyId: string; secretAccessKey: string }

/**
 * Null when R2 is not configured at all. A half-configured server throws:
 * silently falling back to the container's disk would lose uploads on the next
 * deploy, and uploading without MEDIA_BASE_URL would save unreachable URLs.
 */
export function r2Config(env: Record<string, string | undefined> = process.env): R2Config | null {
  const set = R2_VARS.filter((name) => env[name]?.trim())
  if (set.length === 0) return null
  const missing = [...R2_VARS, 'MEDIA_BASE_URL'].filter((name) => !env[name]?.trim())
  if (missing.length) throw new Error(`R2 storage is half configured. Missing: ${missing.join(', ')}`)
  const [endpoint, bucket, accessKeyId, secretAccessKey] = R2_VARS.map((name) => env[name]!.trim())
  return { endpoint, bucket, accessKeyId, secretAccessKey }
}

/**
 * The public URL of a stored file, always on our own domain so installed apps
 * keep working if storage moves. With MEDIA_BASE_URL set the file is served
 * straight from the media domain, never through this server.
 */
export function mediaUrl(filename: string): string {
  const base = process.env.MEDIA_BASE_URL?.trim().replace(/\/+$/, '')
  const name = encodeURIComponent(filename)
  return base ? `${base}/${name}` : `${SITE_URL}/api/media/file/${name}`
}
