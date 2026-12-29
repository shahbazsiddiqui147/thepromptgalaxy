-- One-time copy from Payload's tables (public) into the new ones (cms).
-- Run it through `pnpm cms:copy`, which wraps it in one transaction after
-- source-views.sql. It only reads public. It either copies everything or nothing.

DO $$
DECLARE
  problems text[] := '{}';
  ids text;
BEGIN
  IF EXISTS (SELECT 1 FROM cms.media) OR EXISTS (SELECT 1 FROM cms.categories) OR EXISTS (SELECT 1 FROM cms.styles)
     OR EXISTS (SELECT 1 FROM cms.tools) OR EXISTS (SELECT 1 FROM cms.content_types) OR EXISTS (SELECT 1 FROM cms.prompts)
     OR EXISTS (SELECT 1 FROM cms.users) OR EXISTS (SELECT 1 FROM cms.customers)
     OR EXISTS (SELECT 1 FROM cms.site_settings) OR EXISTS (SELECT 1 FROM cms.ad_settings) THEN
    RAISE EXCEPTION 'The cms tables already hold data. Nothing was copied.';
  END IF;

  -- An article body is Payload's rich-text JSON, which this script cannot turn into HTML.
  SELECT string_agg(id::text, ', ' ORDER BY id) INTO ids FROM src_prompts
  WHERE jsonb_path_exists(article_body, '$.root.children[*] ? (@.type != "paragraph")')
     OR jsonb_path_exists(article_body, '$.root.children[*].children[*]');
  IF ids IS NOT NULL THEN problems := problems || format('prompts %s have an article body, which needs converting first', ids); END IF;

  SELECT string_agg(p.id::text, ', ' ORDER BY p.id) INTO ids
  FROM latest_version l JOIN public.prompts p ON p.id = l.prompt_id
  WHERE p._status = 'published' AND l.status = 'draft';
  IF ids IS NOT NULL THEN problems := problems || format('prompts %s have unpublished changes: publish or discard them in Payload', ids); END IF;

  SELECT string_agg(id::text, ', ' ORDER BY id) INTO ids FROM src_prompts
  WHERE status = 'published'
    AND (slug IS NULL OR published_at IS NULL OR subject_id IS NULL OR art_style_id IS NULL OR content_type_id IS NULL);
  IF ids IS NOT NULL THEN problems := problems || format('published prompts %s are missing a slug, publish date, category, style or content type', ids); END IF;

  SELECT string_agg(slug, ', ' ORDER BY slug) INTO ids FROM (SELECT slug FROM src_prompts WHERE slug IS NOT NULL GROUP BY slug HAVING count(*) > 1) d;
  IF ids IS NOT NULL THEN problems := problems || format('slugs used by more than one prompt: %s', ids); END IF;

  SELECT string_agg(p.id::text, ', ' ORDER BY p.id) INTO ids
  FROM src_prompts p JOIN public.content_types c ON c.id = p.content_type_id
  WHERE COALESCE(p.uses_steps, false) <> COALESCE(c.uses_steps, false);
  IF ids IS NOT NULL THEN problems := problems || format('prompts %s disagree with their content type about steps: save them again in Payload', ids); END IF;

  SELECT string_agg(DISTINCT prompt_id::text, ', ') INTO ids FROM src_prompt_tools WHERE tool_id IS NULL;
  IF ids IS NOT NULL THEN problems := problems || format('prompts %s list a tool that no longer exists', ids); END IF;

  SELECT string_agg(id::text, ', ' ORDER BY id) INTO ids FROM public.media WHERE COALESCE(filename, '') = '';
  IF ids IS NOT NULL THEN problems := problems || format('media %s have no file name', ids); END IF;

  SELECT string_agg(label, ', ') INTO ids FROM (
    SELECT 'category ' || id AS label FROM public.subjects WHERE COALESCE(slug, '') = ''
    UNION ALL SELECT 'style ' || id FROM public.art_styles WHERE COALESCE(slug, '') = ''
    UNION ALL SELECT 'tool ' || id FROM public.tools WHERE COALESCE(slug, '') = ''
    UNION ALL SELECT 'content type ' || id FROM public.content_types WHERE COALESCE(slug, '') = ''
  ) missing;
  IF ids IS NOT NULL THEN problems := problems || format('no slug on %s', ids); END IF;

  SELECT string_agg(id::text, ', ' ORDER BY id) INTO ids FROM public.users WHERE hash IS NULL OR salt IS NULL;
  IF ids IS NOT NULL THEN problems := problems || format('users %s have no password', ids); END IF;

  SELECT string_agg(id::text, ', ' ORDER BY id) INTO ids FROM public.customers WHERE hash IS NULL OR salt IS NULL;
  IF ids IS NOT NULL THEN problems := problems || format('customers %s have no password', ids); END IF;

  IF cardinality(problems) > 0 THEN
    RAISE EXCEPTION E'Nothing was copied:\n- %', array_to_string(problems, E'\n- ');
  END IF;
END $$;

INSERT INTO cms.users (id, name, email, password_hash, created_at, updated_at)
SELECT id, name, email, 'pbkdf2-sha256$25000$' || salt || '$' || hash, created_at, updated_at FROM public.users;

INSERT INTO cms.media (id, filename, alt, mime_type, filesize, width, height,
                       thumb_filename, thumb_filesize, thumb_width, thumb_height,
                       card_filename, card_filesize, card_width, card_height, created_at, updated_at)
SELECT id, filename, alt, mime_type, filesize, width, height,
       sizes_thumbnail_filename, sizes_thumbnail_filesize, sizes_thumbnail_width, sizes_thumbnail_height,
       sizes_card_filename, sizes_card_filesize, sizes_card_width, sizes_card_height, created_at, updated_at
FROM public.media;

INSERT INTO cms.categories (id, name, slug, description, color_hex, sort_order, icon_media_id, created_at, updated_at)
SELECT id, name, slug, description, color_hex, sort_order, icon_id, created_at, updated_at FROM public.subjects;

INSERT INTO cms.styles (id, name, slug, color_hex, sort_order, word_guide, created_at, updated_at)
SELECT a.id, a.name, a.slug, a.color_hex, a.sort_order,
       jsonb_build_object(
         'helps', COALESCE((SELECT jsonb_agg(w.word ORDER BY w._order) FROM public.art_styles_word_choice_guide_helps w
                            WHERE w._parent_id = a.id AND w.word IS NOT NULL), '[]'::jsonb),
         'hurts', COALESCE((SELECT jsonb_agg(w.word ORDER BY w._order) FROM public.art_styles_word_choice_guide_hurts w
                            WHERE w._parent_id = a.id AND w.word IS NOT NULL), '[]'::jsonb)),
       a.created_at, a.updated_at
FROM public.art_styles a;

INSERT INTO cms.tools (id, name, slug, vendor, sort_order, supports_reference_image, supports_chains, active, created_at, updated_at)
SELECT id, name, slug, vendor, sort_order, COALESCE(supports_reference_image, true), COALESCE(supports_chains, false),
       COALESCE(active, true), created_at, updated_at
FROM public.tools;

INSERT INTO cms.content_types (id, name, slug, uses_steps, sort_order, created_at, updated_at)
SELECT id, name, slug, COALESCE(uses_steps, false), sort_order, created_at, updated_at FROM public.content_types;

INSERT INTO cms.prompts (id, title, slug, blurb, category_id, style_id, content_type_id, cover_media_id,
                         reference_required, reference_note, reference_media_id, prompt_text, quick_answer,
                         article_heading, seo_title, seo_description, content_rating, status, published_at,
                         verified_by, last_verified, created_at, updated_at)
SELECT id, COALESCE(title, ''), slug, blurb, subject_id, art_style_id, content_type_id, cover_image_id,
       COALESCE(reference_required, false), reference_note, reference_image_id, prompt_text, quick_answer,
       article_heading, seo_meta_title, seo_meta_description,
       COALESCE(content_rating, 'general')::cms.content_rating, status::cms.prompt_status, published_at,
       verified_by, last_verified, created_at, updated_at
FROM src_prompts;

INSERT INTO cms.prompt_tools (prompt_id, position, tool_id, fit)
SELECT prompt_id, position, tool_id, COALESCE(fit, 'good')::cms.tool_fit FROM src_prompt_tools;

INSERT INTO cms.prompt_steps (prompt_id, position, label, note, prompt_text, example_media_id)
SELECT prompt_id, position, label, note, prompt_text, example_media_id FROM src_prompt_steps;

INSERT INTO cms.prompt_examples (prompt_id, position, media_id, note)
SELECT prompt_id, position, media_id, note FROM src_prompt_examples;

INSERT INTO cms.prompt_faqs (prompt_id, position, question, answer)
SELECT prompt_id, position, question, answer FROM src_prompt_faqs;

INSERT INTO cms.prompt_related (prompt_id, position, related_prompt_id)
SELECT prompt_id, position, related_prompt_id FROM src_prompt_related;

-- Sessions are not copied: signed-in customers sign in once more.
INSERT INTO cms.customers (id, name, email, password_hash, created_at, updated_at)
SELECT id, name, email, 'pbkdf2-sha256$25000$' || salt || '$' || hash, created_at, updated_at FROM public.customers;

INSERT INTO cms.saved_prompts (customer_id, prompt_id, position)
SELECT customer_id, prompt_id, position FROM src_saved_prompts;

INSERT INTO cms.site_settings (id, logo_media_id, favicon_media_id, updated_at)
SELECT 1, logo_id, favicon_id, COALESCE(updated_at, now()) FROM public.site_settings ORDER BY id LIMIT 1;

INSERT INTO cms.ad_settings (id, enabled, leaderboard_code, in_content_code, sidebar_code, updated_at)
SELECT 1, COALESCE(enabled, false), leaderboard_code, in_content_code, sidebar_code, COALESCE(updated_at, now())
FROM public.ad_settings ORDER BY id LIMIT 1;

-- New ids continue after every id Payload handed out, including deleted rows.
SELECT setval(pg_get_serial_sequence('cms.' || t.new_table, 'id'),
              GREATEST(t.highest, (SELECT CASE WHEN s.used THEN s.last ELSE 0 END)) + 1, false)
FROM (
  SELECT 'media' AS new_table, COALESCE((SELECT max(id) FROM cms.media), 0) AS highest
  UNION ALL SELECT 'categories', COALESCE((SELECT max(id) FROM cms.categories), 0)
  UNION ALL SELECT 'styles', COALESCE((SELECT max(id) FROM cms.styles), 0)
  UNION ALL SELECT 'tools', COALESCE((SELECT max(id) FROM cms.tools), 0)
  UNION ALL SELECT 'content_types', COALESCE((SELECT max(id) FROM cms.content_types), 0)
  UNION ALL SELECT 'users', COALESCE((SELECT max(id) FROM cms.users), 0)
  UNION ALL SELECT 'prompts', COALESCE((SELECT max(id) FROM cms.prompts), 0)
  UNION ALL SELECT 'customers', COALESCE((SELECT max(id) FROM cms.customers), 0)
) t
JOIN (
  SELECT 'media' AS new_table, last_value AS last, is_called AS used FROM public.media_id_seq
  UNION ALL SELECT 'categories', last_value, is_called FROM public.subjects_id_seq
  UNION ALL SELECT 'styles', last_value, is_called FROM public.art_styles_id_seq
  UNION ALL SELECT 'tools', last_value, is_called FROM public.tools_id_seq
  UNION ALL SELECT 'content_types', last_value, is_called FROM public.content_types_id_seq
  UNION ALL SELECT 'users', last_value, is_called FROM public.users_id_seq
  UNION ALL SELECT 'prompts', last_value, is_called FROM public.prompts_id_seq
  UNION ALL SELECT 'customers', last_value, is_called FROM public.customers_id_seq
) s USING (new_table);
