/** Rows as Payload stores them, including the awkward cases the copy has to survive. */
import { pbkdf2Sync } from 'node:crypto'
import type pg from 'pg'

export const ADMIN_PASSWORD = 'admin-fixture-password'
export const CUSTOMER_PASSWORD = 'customer-fixture-password'
export const AT = '2026-01-15 10:20:30.123+00'
export const LATER = '2026-02-20 08:00:00.456+00'

const payloadHash = (password: string, salt: string) => pbkdf2Sync(password, salt, 25000, 512, 'sha256').toString('hex')

export async function seedPayload(pool: pg.Pool): Promise<void> {
  await pool.query(
    `INSERT INTO users (id, name, email, salt, hash, created_at, updated_at) VALUES (1, 'Admin', 'admin@example.test', 'aaaa', $1, '${AT}', '${AT}')`,
    [payloadHash(ADMIN_PASSWORD, 'aaaa')],
  )
  await pool.query(
    `INSERT INTO customers (id, name, email, salt, hash, created_at, updated_at) VALUES (7, 'Cust', 'cust@example.test', 'bbbb', $1, '${AT}', '${AT}')`,
    [payloadHash(CUSTOMER_PASSWORD, 'bbbb')],
  )
  await pool.query(`
    INSERT INTO media (id, alt, filename, mime_type, filesize, width, height, created_at, updated_at,
                       sizes_thumbnail_filename, sizes_thumbnail_width, sizes_thumbnail_height, sizes_thumbnail_filesize,
                       sizes_card_filename, sizes_card_width, sizes_card_height, sizes_card_filesize) VALUES
      (1, 'cover', 'cover.webp', 'image/webp', 1000, 1024, 1280, '${AT}', '${AT}', 'cover-400x500.webp', 400, 500, 100, 'cover-800x1000.webp', 800, 1000, 300),
      (2, 'example', 'example.webp', 'image/webp', 900, 1024, 1280, '${AT}', '${AT}', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL),
      (3, 'face', 'face.webp', 'image/webp', 800, 800, 1000, '${AT}', '${AT}', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);

    INSERT INTO subjects (id, name, slug, description, color_hex, sort_order, icon_id, created_at, updated_at)
      VALUES (5, 'Portrait', 'portrait', 'People', '#111111', 2, 2, '${AT}', '${AT}');
    INSERT INTO art_styles (id, name, slug, color_hex, sort_order, created_at, updated_at)
      VALUES (3, 'Retro', 'retro', '#222222', 1, '${AT}', '${AT}');
    INSERT INTO art_styles_word_choice_guide_helps (_order, _parent_id, id, word) VALUES (2, 3, 'h2', 'grain'), (1, 3, 'h1', 'flash');
    INSERT INTO art_styles_word_choice_guide_hurts (_order, _parent_id, id, word) VALUES (1, 3, 'u1', 'hdr');
    INSERT INTO tools (id, name, slug, vendor, sort_order, created_at, updated_at) VALUES
      (1, 'ChatGPT', 'chatgpt', 'OpenAI', 1, '${AT}', '${AT}'), (2, 'Midjourney', 'midjourney', 'Midjourney', 2, '${AT}', '${AT}');
    INSERT INTO content_types (id, name, slug, uses_steps, sort_order, created_at, updated_at) VALUES
      (1, 'Single', 'single', false, 1, '${AT}', '${AT}'), (2, 'Chain', 'chain', true, 2, '${AT}', '${AT}');

    -- 10: published. 11: published chain. 12: draft whose main row is stale. 13: draft with no version.
    INSERT INTO prompts (id, title, slug, blurb, subject_id, art_style_id, content_type_id, content_type_uses_steps, cover_image_id,
                         reference_required, reference_note, reference_image_id, prompt_text, quick_answer, seo_meta_title,
                         content_rating, published_at, verification_verified_by_id, verification_last_verified, _status, created_at, updated_at) VALUES
      (10, 'Ten', 'ten', 'blurb ten', 5, 3, 1, false, 1, true, 'Face only', 3, 'text ten', 'quick', 'Ten SEO', 'general', '${AT}', 1, '${AT}', 'published', '${AT}', '${AT}'),
      (11, 'Eleven', 'eleven', 'blurb eleven', 5, 3, 2, true, 1, false, NULL, NULL, NULL, NULL, NULL, 'teen', '${AT}', NULL, NULL, 'published', '${AT}', '${AT}'),
      (12, 'Twelve old', 'twelve', 'old blurb', 5, 3, 1, false, NULL, false, NULL, NULL, 'old text', NULL, NULL, 'general', NULL, NULL, NULL, 'draft', '${AT}', '${AT}'),
      (13, 'Thirteen', 'thirteen', NULL, NULL, NULL, NULL, false, NULL, false, NULL, NULL, NULL, NULL, NULL, 'general', NULL, NULL, NULL, 'draft', '${AT}', '${AT}');
    UPDATE prompts SET article_body = '{"root":{"type":"root","children":[{"type":"paragraph","children":[]}]}}' WHERE id = 10;

    INSERT INTO prompts_tools (_order, _parent_id, id, tool_id, fit) VALUES
      (1, 10, 't1', 2, 'great'), (2, 10, 't2', 1, 'good'), (1, 11, 't3', 1, 'good'), (1, 12, 't4', 1, 'good');
    INSERT INTO prompts_faqs (_order, _parent_id, id, question, answer) VALUES (1, 10, 'f1', 'q1', 'a1'), (2, 10, 'f2', 'q2', 'a2'), (1, 12, 'f3', 'old q', 'old a');
    INSERT INTO prompts_example_results (_order, _parent_id, id, image_id, note) VALUES (1, 10, 'e1', 2, 'first');
    INSERT INTO prompts_steps (_order, _parent_id, id, label, note, prompt_text, example_result_id) VALUES
      (1, 11, 's1', 'Base', 'n1', 'step one', 2), (2, 11, 's2', 'Relight', 'n2', 'step two', NULL);
    INSERT INTO prompts_rels ("order", parent_id, path, prompts_id) VALUES (1, 10, 'similarPrompts', 11);

    INSERT INTO _prompts_v (id, parent_id, version_title, version_slug, version_blurb, version_subject_id, version_art_style_id,
                            version_content_type_id, version_content_type_uses_steps, version_prompt_text, version_content_rating,
                            version__status, version_updated_at, version_created_at, latest) VALUES
      (100, 10, 'Ten', 'ten', 'blurb ten', 5, 3, 1, false, 'text ten', 'general', 'published', '${AT}', '${AT}', true),
      (101, 12, 'Twelve old', 'twelve', 'old blurb', 5, 3, 1, false, 'old text', 'general', 'draft', '${AT}', '${AT}', false),
      (102, 12, 'Twelve new', 'twelve', 'new blurb', 5, 3, 1, false, 'new text', 'general', 'draft', '${LATER}', '${AT}', true);
    INSERT INTO _prompts_v_version_tools (_order, _parent_id, tool_id, fit) VALUES (1, 102, 2, 'great');
    INSERT INTO _prompts_v_version_faqs (_order, _parent_id, question, answer) VALUES (1, 102, 'new q', 'new a');
    INSERT INTO _prompts_v_rels ("order", parent_id, path, prompts_id) VALUES (1, 102, 'version.similarPrompts', 10);

    INSERT INTO customers_rels ("order", parent_id, path, prompts_id) VALUES (1, 7, 'savedPrompts', 11), (2, 7, 'savedPrompts', 10);
    INSERT INTO customers_sessions (_order, _parent_id, id, created_at, expires_at) VALUES (1, 7, 'sess', '${AT}', '${LATER}');
    INSERT INTO ad_settings (id, enabled, leaderboard_code, updated_at, created_at) VALUES (1, false, '<b>ad</b>', '${AT}', '${AT}');
    INSERT INTO site_settings (id, logo_id, favicon_id, updated_at, created_at) VALUES (1, 3, NULL, '${AT}', '${AT}');

    -- Higher than any surviving row, as after deletions.
    SELECT setval('prompts_id_seq', 40), setval('media_id_seq', 9);
  `)
}
