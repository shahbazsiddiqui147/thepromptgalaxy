import { revalidatePath } from 'next/cache'
import { importPrompt } from '@/lib/admin/import'
import { adminRoute } from '@/lib/admin/route'
import { MAX_UPLOAD_BYTES } from '@/lib/media/library'

// One prompt per request, so a long batch shows progress and a failure names its prompt.
export async function POST(request: Request) {
  return adminRoute(request, 3 * MAX_UPLOAD_BYTES + 2_000_000, async () => {
    const form = await request.formData()
    const files = await Promise.all(
      form.getAll('files').filter((item): item is File => item instanceof File).map(async (file) => ({ name: file.name, data: Buffer.from(await file.arrayBuffer()) })),
    )
    const result = await importPrompt(String(form.get('manifest') ?? ''), String(form.get('slug') ?? ''), files)
    revalidatePath('/', 'layout')
    return result
  })
}
