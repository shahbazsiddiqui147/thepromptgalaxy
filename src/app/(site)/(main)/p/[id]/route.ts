import { getPromptById } from '@/lib/queries'

// Stable id-based alias for a prompt: /p/123/ -> /{category}/{style}/{slug}/.
// Apps and shared links can use the id forever, while the human URL is free to
// change (for example if the category or style is reassigned). Aliases are kept
// out of the index in robots.ts; only the canonical URL is indexed.
export const dynamic = 'force-dynamic'

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id: rawId } = await params
  const id = /^\d{1,9}$/.test(rawId) ? Number(rawId) : 0
  const prompt = id ? await getPromptById(id) : null
  if (!prompt) return new Response('Not found', { status: 404 })

  return new Response(null, {
    status: 308,
    headers: {
      Location: `/${prompt.category.slug}/${prompt.style.slug}/${prompt.slug}/`,
      // Short cache: the target can change if the category or style is reassigned.
      'Cache-Control': 'public, max-age=300',
    },
  })
}
