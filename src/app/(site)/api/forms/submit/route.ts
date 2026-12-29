import { IMAGE_MAX_BYTES } from '@/lib/forms/fields'
import { formRoute } from '@/lib/forms/route'
import { receiveSubmission } from '@/lib/forms/submissions'

export const POST = (request: Request) =>
  formRoute(request, IMAGE_MAX_BYTES + 64 * 1024, async (fields, form, address) => {
    const image = form.get('image')
    await receiveSubmission(fields, image instanceof File ? Buffer.from(await image.arrayBuffer()) : null, address)
  })
