import { getSiteIndexData } from '@/lib/queries'
import { buildLlmsText } from '@/lib/siteIndex'

export const dynamic = 'force-dynamic'

export async function GET() {
  return new Response(buildLlmsText(await getSiteIndexData()), {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  })
}
