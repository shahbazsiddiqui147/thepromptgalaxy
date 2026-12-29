// Query-string parsing and the pagination cursor. Pure functions.
import { z } from 'zod'
import { ApiError } from './http'

const positiveInt = z.coerce.number().int().positive()

/**
 * v1 never returns "mature" prompts. "teen" means general plus teen.
 */
export const ratingQuery = z.object({
  maxRating: z.enum(['general', 'teen']).default('general'),
})

export const promptsQuery = ratingQuery.extend({
  tool: positiveInt.optional(),
  category: positiveInt.optional(),
  style: positiveInt.optional(),
  contentType: positiveInt.optional(),
  reference: z.enum(['true', 'false']).optional(),
  q: z.string().trim().min(1).max(100).optional(),
  sort: z.enum(['newest']).default('newest'),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  cursor: z.string().max(200).optional(),
})

export type PromptsQuery = z.infer<typeof promptsQuery>
export type MaxRating = z.infer<typeof ratingQuery>['maxRating']

export function allowedRatings(maxRating: MaxRating): ('general' | 'teen')[] {
  return maxRating === 'teen' ? ['general', 'teen'] : ['general']
}

/** Unknown parameters are ignored; invalid values are a 400. */
export function parseQuery<T extends z.ZodType>(schema: T, url: URL): z.infer<T> {
  const params: Record<string, string> = {}
  for (const [key, value] of url.searchParams) if (value !== '') params[key] = value
  const result = schema.safeParse(params)
  if (!result.success) {
    const issue = result.error.issues[0]
    throw new ApiError(400, 'invalid_request', `Invalid query parameter "${issue.path.join('.')}".`)
  }
  return result.data
}

export type Cursor = { publishedAt: string; id: number }

const cursorShape = z.tuple([z.iso.datetime(), z.number().int().positive()])

export function encodeCursor({ publishedAt, id }: Cursor): string {
  return Buffer.from(JSON.stringify([publishedAt, id])).toString('base64url')
}

export function decodeCursor(value: string): Cursor {
  try {
    const [publishedAt, id] = cursorShape.parse(JSON.parse(Buffer.from(value, 'base64url').toString('utf8')))
    return { publishedAt, id }
  } catch {
    throw new ApiError(400, 'invalid_cursor', 'The cursor is not valid. Start again without it.')
  }
}
