/** The guard every admin route handler runs through: same origin, signed in, errors as JSON. */
import 'server-only'

import { friendly } from './errors'
import { isSameOrigin } from './origin'
import { getAdmin } from './session'

const refuse = (status: number, error: string) => Response.json({ error }, { status, headers: { 'Cache-Control': 'no-store' } })

export async function adminRoute(request: Request, maxBytes: number, handler: () => Promise<unknown>): Promise<Response> {
  if (!isSameOrigin(request.headers)) return refuse(403, 'Request refused.')
  if (!(await getAdmin())) return refuse(401, 'Your session has ended. Sign in again.')
  if (Number(request.headers.get('content-length') ?? 0) > maxBytes) return refuse(413, 'That upload is too large.')
  try {
    return Response.json(await handler(), { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    return refuse(400, friendly(error))
  }
}
