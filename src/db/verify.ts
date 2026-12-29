/**
 * Proves the copy: for every table, what Payload's tables say should be there is
 * compared with what is in cms, in both directions. The expected side is written
 * out here again on purpose, not shared with copy.sql. Only row keys are
 * reported, never contents. Meant for straight after the copy: any later edit in
 * either system shows up as a difference.
 */
import { readFile } from 'node:fs/promises'
import type pg from 'pg'

export type TableCheck = { table: string; source: number; copied: number; differing: string[] }

type Check = { table: string; key: string[]; expected: string; actual: string }

/** Both sides selecting the same columns by name, only the source relation differs. */
const same = (table: string, key: string[], columns: string, from: string): Check => ({
  table,
  key,
  expected: `SELECT ${columns} FROM ${from}`,
  actual: `SELECT ${columns} FROM cms.${table}`,
})

const account = (table: 'users' | 'customers'): Check => ({
  table,
  key: ['id'],
  expected: `SELECT id, name, email, 'pbkdf2-sha256$25000$' || salt || '$' || hash AS password_hash, created_at, updated_at FROM public.${table}`,
  actual: `SELECT id, name, email, password_hash, created_at, updated_at FROM cms.${table}`,
})

const taxonomy = 'id, name, slug, sort_order, created_at, updated_at'

const CHECKS: Check[] = [
  account('users'),
  {
    table: 'media',
    key: ['id'],
    expected: `SELECT id, filename, alt, mime_type, filesize, width, height, sizes_thumbnail_filename, sizes_thumbnail_filesize,
                      sizes_thumbnail_width, sizes_thumbnail_height, sizes_card_filename, sizes_card_filesize, sizes_card_width,
                      sizes_card_height, created_at, updated_at FROM public.media`,
    actual: `SELECT id, filename, alt, mime_type, filesize, width, height, thumb_filename, thumb_filesize, thumb_width,
                    thumb_height, card_filename, card_filesize, card_width, card_height, created_at, updated_at FROM cms.media`,
  },
  {
    table: 'categories',
    key: ['id'],
    expected: `SELECT ${taxonomy}, description, color_hex, icon_id FROM public.subjects`,
    actual: `SELECT ${taxonomy}, description, color_hex, icon_media_id FROM cms.categories`,
  },
  {
    table: 'styles',
    key: ['id'],
    expected: `SELECT ${taxonomy}, color_hex, jsonb_build_object(
                 'helps', COALESCE((SELECT jsonb_agg(w.word ORDER BY w._order) FROM public.art_styles_word_choice_guide_helps w WHERE w._parent_id = a.id AND w.word IS NOT NULL), '[]'::jsonb),
                 'hurts', COALESCE((SELECT jsonb_agg(w.word ORDER BY w._order) FROM public.art_styles_word_choice_guide_hurts w WHERE w._parent_id = a.id AND w.word IS NOT NULL), '[]'::jsonb))
               FROM public.art_styles a`,
    actual: `SELECT ${taxonomy}, color_hex, word_guide FROM cms.styles`,
  },
  {
    table: 'tools',
    key: ['id'],
    expected: `SELECT ${taxonomy}, vendor, COALESCE(supports_reference_image, true), COALESCE(supports_chains, false), COALESCE(active, true) FROM public.tools`,
    actual: `SELECT ${taxonomy}, vendor, supports_reference_image, supports_chains, active FROM cms.tools`,
  },
  {
    table: 'content_types',
    key: ['id'],
    expected: `SELECT ${taxonomy}, COALESCE(uses_steps, false) FROM public.content_types`,
    actual: `SELECT ${taxonomy}, uses_steps FROM cms.content_types`,
  },
  {
    table: 'prompts',
    key: ['id'],
    expected: `SELECT id, COALESCE(title, ''), slug, blurb, subject_id, art_style_id, content_type_id, cover_image_id,
                      COALESCE(reference_required, false), reference_note, reference_image_id, prompt_text, quick_answer,
                      article_heading, NULL::text, seo_meta_title, seo_meta_description, COALESCE(content_rating, 'general'),
                      status, published_at, verified_by, last_verified, created_at, updated_at FROM src_prompts`,
    actual: `SELECT id, title, slug, blurb, category_id, style_id, content_type_id, cover_media_id, reference_required,
                    reference_note, reference_media_id, prompt_text, quick_answer, article_heading, article_html, seo_title,
                    seo_description, content_rating::text, status::text, published_at, verified_by, last_verified,
                    created_at, updated_at FROM cms.prompts`,
  },
  {
    table: 'prompt_tools',
    key: ['prompt_id', 'position'],
    expected: `SELECT prompt_id, position, tool_id, COALESCE(fit, 'good') AS fit FROM src_prompt_tools`,
    actual: `SELECT prompt_id, position, tool_id, fit::text AS fit FROM cms.prompt_tools`,
  },
  same('prompt_steps', ['prompt_id', 'position'], 'prompt_id, position, label, note, prompt_text, example_media_id', 'src_prompt_steps'),
  same('prompt_examples', ['prompt_id', 'position'], 'prompt_id, position, media_id, note', 'src_prompt_examples'),
  same('prompt_faqs', ['prompt_id', 'position'], 'prompt_id, position, question, answer', 'src_prompt_faqs'),
  same('prompt_related', ['prompt_id', 'position'], 'prompt_id, position, related_prompt_id', 'src_prompt_related'),
  account('customers'),
  same('saved_prompts', ['customer_id', 'prompt_id'], 'customer_id, prompt_id, position', 'src_saved_prompts'),
  {
    table: 'site_settings',
    key: ['id'],
    expected: `SELECT 1 AS id, s.logo_id, s.favicon_id FROM public.site_settings s ORDER BY s.id LIMIT 1`,
    actual: `SELECT id, logo_media_id, favicon_media_id FROM cms.site_settings`,
  },
  {
    table: 'ad_settings',
    key: ['id'],
    expected: `SELECT 1 AS id, COALESCE(s.enabled, false) AS enabled, s.leaderboard_code, s.in_content_code, s.sidebar_code
               FROM public.ad_settings s ORDER BY s.id LIMIT 1`,
    actual: `SELECT id, enabled, leaderboard_code, in_content_code, sidebar_code FROM cms.ad_settings`,
  },
]

export async function verifyCopy(pool: pg.Pool): Promise<TableCheck[]> {
  const views = await readFile(new URL('./sql/source-views.sql', import.meta.url), 'utf8')
  const client = await pool.connect()
  try {
    await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ')
    await client.query(views)
    const report: TableCheck[] = []
    for (const { table, key, expected, actual } of CHECKS) {
      const names = key.join(', ')
      const { rows } = await client.query<{ source: number; copied: number; differing: string[] }>(
        `WITH e AS (${expected}), a AS (${actual}),
              d AS ((SELECT * FROM e EXCEPT ALL SELECT * FROM a) UNION ALL (SELECT * FROM a EXCEPT ALL SELECT * FROM e))
         SELECT (SELECT count(*) FROM e)::int AS source, (SELECT count(*) FROM a)::int AS copied,
                COALESCE((SELECT json_agg(DISTINCT concat_ws('/', ${names})) FROM d), '[]'::json) AS differing`,
      )
      report.push({ table, ...rows[0] })
    }
    return report
  } finally {
    await client.query('ROLLBACK').catch(() => {})
    client.release(true)
  }
}

export type MediaCheck = { checked: number; failed: { file: string; status: string }[] }

/** HEADs every file the copied media rows point at: original, thumbnail and card. */
export async function checkMediaUrls(pool: pg.Pool, baseUrl: string): Promise<MediaCheck> {
  const { rows } = await pool.query<{ file: string }>(
    `SELECT DISTINCT file FROM cms.media, unnest(ARRAY[filename, thumb_filename, card_filename]) AS file
     WHERE file IS NOT NULL ORDER BY file`,
  )
  const base = baseUrl.replace(/\/+$/, '')
  const queue = rows.map((row) => row.file)
  const failed: MediaCheck['failed'] = []

  const worker = async () => {
    for (let file = queue.shift(); file !== undefined; file = queue.shift()) {
      try {
        const response = await fetch(`${base}/${encodeURIComponent(file)}`, { method: 'HEAD', signal: AbortSignal.timeout(20_000) })
        if (response.status !== 200) failed.push({ file, status: String(response.status) })
      } catch (error) {
        failed.push({ file, status: (error as Error).message })
      }
    }
  }
  await Promise.all(Array.from({ length: 8 }, worker))

  return { checked: rows.length, failed: failed.sort((a, b) => a.file.localeCompare(b.file)) }
}
