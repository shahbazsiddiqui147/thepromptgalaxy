import { listPrompts } from '@/lib/api/v1/data'
import { respond } from '@/lib/api/v1/http'
import { parseQuery, promptsQuery } from '@/lib/api/v1/query'

export const dynamic = 'force-dynamic'

export function GET(request: Request) {
  return respond(request, async (url) => listPrompts(parseQuery(promptsQuery, url)))
}
