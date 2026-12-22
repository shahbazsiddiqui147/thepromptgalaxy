import { respond } from '@/lib/api/v1/http'
import { buildOpenApi } from '@/lib/api/v1/openapi'

export const dynamic = 'force-dynamic'

export function GET(request: Request) {
  return respond(request, async () => buildOpenApi())
}
