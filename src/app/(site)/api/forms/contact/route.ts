import { receiveContact } from '@/lib/forms/contact'
import { formRoute } from '@/lib/forms/route'

export const POST = (request: Request) =>
  formRoute(request, 32 * 1024, (fields, _form, address) => receiveContact(fields, address))
