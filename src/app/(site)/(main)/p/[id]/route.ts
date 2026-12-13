import { getPayloadClient } from '@/lib/payload-client'
import type { ArtStyle, Subject } from '@/payload-types'

// Stable id-based alias for a prompt: /p/123/ -> /{category}/{style}/{slug}/.
// Apps and shared links can use the id forever, while the human URL is free to
// change (for example if the category or style is reassigned). Aliases are kept
// out of the index in robots.ts; only the canonical URL is indexed.
export const dynamic = 'force-dynamic'

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id: rawId } = await params
  if (!/^\d{1,12}$/.test(rawId)) return new Response('Not found', { status: 404 })

  const payload = await getPayloadClient()
  const result = await payload.find({
    collection: 'prompts',
    where: { and: [{ id: { equals: Number(rawId) } }, { _status: { equals: 'published' } }] },
    depth: 1,
    limit: 1,
  })
  const prompt = result.docs[0]
  const subject = prompt?.subject as Subject | number | undefined
  const style = prompt?.artStyle as ArtStyle | number | undefined
  if (!prompt || !prompt.slug || typeof subject !== 'object' || typeof style !== 'object' || !subject?.slug || !style?.slug) {
    return new Response('Not found', { status: 404 })
  }

  return new Response(null, {
    status: 308,
    headers: {
      Location: `/${subject.slug}/${style.slug}/${prompt.slug}/`,
      // Short cache: the target can change if the category or style is reassigned.
      'Cache-Control': 'public, max-age=300',
    },
  })
}
