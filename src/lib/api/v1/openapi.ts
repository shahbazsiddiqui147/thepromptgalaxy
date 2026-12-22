// Builds the OpenAPI document from the zod schemas. The app repo generates its
// types from this. Keep it free of Payload imports so the contract test can run
// without a database.
import { z } from 'zod'
import { SITE_URL } from '@/lib/siteIndex'
import { promptsQuery, ratingQuery } from './query'
import * as schemas from './schemas'

// "input" mode leaves objects open (no additionalProperties: false), so a client
// generated from today's document accepts fields added later.
function jsonSchema(schema: z.ZodType): Record<string, unknown> {
  const { $schema: _, ...rest } = z.toJSONSchema(schema, { io: 'input' }) as Record<string, unknown>
  return rest
}

function queryParameters(schema: z.ZodObject) {
  const described = jsonSchema(schema) as { properties?: Record<string, unknown> }
  return Object.entries(described.properties ?? {}).map(([name, value]) => ({
    name,
    in: 'query',
    required: false,
    schema: value,
  }))
}

const json = (schema: z.ZodType) => ({ 'application/json': { schema: jsonSchema(schema) } })

function get(summary: string, response: z.ZodType, parameters: unknown[] = [], extra: Record<string, unknown> = {}) {
  return {
    get: {
      summary,
      parameters,
      responses: {
        '200': { description: 'OK', content: json(response) },
        '400': { description: 'Invalid request', content: json(schemas.errorResponse) },
        '429': { description: 'Rate limited', content: json(schemas.errorResponse) },
        ...extra,
      },
    },
  }
}

export function buildOpenApi() {
  const rating = queryParameters(ratingQuery)
  return {
    openapi: '3.1.0',
    info: { title: 'The Prompt Galaxy API', version: '1' },
    servers: [{ url: SITE_URL }],
    paths: {
      '/api/v1/meta/': get('API status, counts and content types', schemas.metaResponse, rating),
      '/api/v1/tools/': get('Active tools', schemas.toolsResponse, rating),
      '/api/v1/styles/': get('Art styles', schemas.stylesResponse, rating),
      '/api/v1/categories/': get('Categories', schemas.categoriesResponse, rating),
      '/api/v1/prompts/': get('Published prompts, newest first', schemas.promptsResponse, queryParameters(promptsQuery)),
      '/api/v1/prompts/{id}/': get(
        'One prompt',
        schemas.promptResponse,
        [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }, ...rating],
        { '404': { description: 'Not found', content: json(schemas.errorResponse) } },
      ),
    },
  }
}
