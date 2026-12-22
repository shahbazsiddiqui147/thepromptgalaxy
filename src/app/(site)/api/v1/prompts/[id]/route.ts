import { getPrompt } from '@/lib/api/v1/data'
import { respond } from '@/lib/api/v1/http'
import { parseQuery, ratingQuery } from '@/lib/api/v1/query'

export const dynamic = 'force-dynamic'

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return respond(request, async (url) => ({ data: await getPrompt(id, parseQuery(ratingQuery, url).maxRating) }))
}
