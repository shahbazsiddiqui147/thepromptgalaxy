import { optionalId } from '@/lib/admin/http'
import { submissionImage } from '@/lib/admin/inbox'
import { getAdmin } from '@/lib/admin/session'

/** An image a stranger sent: shown to admins only, and never cached or sniffed. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await getAdmin())) return new Response('Sign in', { status: 401 })
  const id = optionalId((await params).id)
  const image = id ? await submissionImage(id) : null
  if (!image) return new Response('Not found', { status: 404 })
  return new Response(new Uint8Array(image.data), {
    headers: { 'Content-Type': image.mimeType, 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' },
  })
}
