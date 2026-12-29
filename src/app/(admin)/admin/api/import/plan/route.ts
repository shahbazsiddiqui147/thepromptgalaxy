import { planImport } from '@/lib/admin/import'
import { adminRoute } from '@/lib/admin/route'

// Writes nothing: takes the manifest and the file names, and says what an import would do.
export async function POST(request: Request) {
  return adminRoute(request, 2_000_000, async () => {
    const body = (await request.json()) as { manifest?: unknown; files?: unknown; onlyWithImages?: unknown }
    const files = Array.isArray(body.files) ? body.files.filter((name): name is string => typeof name === 'string') : []
    return planImport(String(body.manifest ?? ''), files, { onlyWithImages: Boolean(body.onlyWithImages) })
  })
}
