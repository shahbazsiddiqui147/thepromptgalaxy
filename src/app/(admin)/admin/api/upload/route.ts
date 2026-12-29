import { AdminError } from '@/lib/admin/errors'
import { adminRoute } from '@/lib/admin/route'
import { MAX_UPLOAD_BYTES, toCard, uploadImage } from '@/lib/media/library'

export async function POST(request: Request) {
  return adminRoute(request, MAX_UPLOAD_BYTES + 100_000, async () => {
    const form = await request.formData()
    const file = form.get('file')
    if (!(file instanceof File)) throw new AdminError('Choose an image.')
    const row = await uploadImage(Buffer.from(await file.arrayBuffer()), file.name, String(form.get('alt') ?? ''))
    return { doc: toCard(row) }
  })
}
