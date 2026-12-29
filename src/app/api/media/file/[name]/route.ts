/**
 * Serves uploaded images from disk when no R2 bucket is configured, which is how
 * the admin is run locally. With R2 the browser loads them from the media domain.
 */
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { localMediaDir } from '@/lib/media/store'
import { r2Config } from '@/lib/storage'

const NOT_FOUND = new Response('Not found', { status: 404 })

export async function GET(_request: Request, { params }: { params: Promise<{ name: string }> }) {
  const { name } = await params
  if (r2Config() || name !== path.basename(name) || name.includes('\\') || !name.endsWith('.webp')) return NOT_FOUND.clone()
  try {
    const data = await readFile(path.join(localMediaDir(), name))
    return new Response(new Uint8Array(data), { headers: { 'Content-Type': 'image/webp', 'Cache-Control': 'no-cache' } })
  } catch {
    return NOT_FOUND.clone()
  }
}
