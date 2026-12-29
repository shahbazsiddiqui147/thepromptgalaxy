/** The wrapper both public form endpoints run through. */
import { isSameOrigin } from '@/lib/admin/origin'
import { addressKey } from '@/lib/auth/address'
import { createLimiter } from '@/lib/auth/attempts'
import { FormError, readForm, type Fields } from './guard'

// Every post counts, refused ones too, so hammering costs the sender and not the server.
const posts = createLimiter(30, 10 * 60_000)

const answer = (status: number, body: { ok: true } | { error: string }) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } })

export async function formRoute(
  request: Request,
  maxBytes: number,
  receive: (fields: Fields, form: FormData, address: string) => Promise<void>,
): Promise<Response> {
  if (!isSameOrigin(request.headers)) return answer(403, { error: 'Request refused.' })
  const address = addressKey(request.headers)
  if (!posts.take(address)) return answer(429, { error: 'Too many tries. Please wait a few minutes.' })
  try {
    const form = await readForm(request, maxBytes)
    const fields: Fields = {}
    for (const [name, value] of form) if (typeof value === 'string') fields[name] = value
    await receive(fields, form, address)
    return answer(200, { ok: true })
  } catch (error) {
    if (error instanceof FormError) return answer(400, { error: error.message })
    console.error('form post failed', error)
    return answer(500, { error: 'Something went wrong on our side. Please try again later.' })
  }
}
