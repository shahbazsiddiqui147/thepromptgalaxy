-- Each prompt's current content, read from Payload's tables. Temporary views:
-- they exist only in the session that runs the copy or the verification.
--
-- Payload saves a draft edit only to its versions table and leaves the main row
-- as it was. So a draft is read from its latest version, and a published prompt
-- from the main row.

CREATE TEMP VIEW latest_version AS
SELECT DISTINCT ON (parent_id) id AS version_id, parent_id AS prompt_id, version__status::text AS status
FROM public._prompts_v
WHERE latest AND parent_id IS NOT NULL
ORDER BY parent_id, updated_at DESC, id DESC;

CREATE TEMP VIEW draft_source AS
SELECT l.version_id, l.prompt_id
FROM latest_version l JOIN public.prompts p ON p.id = l.prompt_id
WHERE p._status = 'draft';

CREATE TEMP VIEW src_prompts AS
SELECT p.id, p.title, NULLIF(p.slug, '') AS slug, p.blurb, p.subject_id, p.art_style_id, p.content_type_id,
       p.content_type_uses_steps AS uses_steps, p.cover_image_id, p.reference_required, p.reference_note,
       p.reference_image_id, p.prompt_text, p.quick_answer, p.article_heading, p.article_body,
       p.seo_meta_title, p.seo_meta_description, p.content_rating::text AS content_rating,
       p._status::text AS status, p.published_at, p.verification_verified_by_id AS verified_by,
       p.verification_last_verified AS last_verified, p.created_at, p.updated_at
FROM public.prompts p
WHERE p.id NOT IN (SELECT prompt_id FROM draft_source)
UNION ALL
SELECT p.id, v.version_title, NULLIF(v.version_slug, ''), v.version_blurb, v.version_subject_id, v.version_art_style_id,
       v.version_content_type_id, v.version_content_type_uses_steps, v.version_cover_image_id, v.version_reference_required,
       v.version_reference_note, v.version_reference_image_id, v.version_prompt_text, v.version_quick_answer,
       v.version_article_heading, v.version_article_body, v.version_seo_meta_title, v.version_seo_meta_description,
       v.version_content_rating::text, 'draft', v.version_published_at, v.version_verification_verified_by_id,
       v.version_verification_last_verified, p.created_at, v.version_updated_at
FROM draft_source d
JOIN public._prompts_v v ON v.id = d.version_id
JOIN public.prompts p ON p.id = d.prompt_id;

CREATE TEMP VIEW src_prompt_tools AS
SELECT _parent_id AS prompt_id, _order AS position, tool_id, fit::text AS fit
FROM public.prompts_tools WHERE _parent_id NOT IN (SELECT prompt_id FROM draft_source)
UNION ALL
SELECT d.prompt_id, t._order, t.tool_id, t.fit::text
FROM draft_source d JOIN public._prompts_v_version_tools t ON t._parent_id = d.version_id;

CREATE TEMP VIEW src_prompt_steps AS
SELECT _parent_id AS prompt_id, _order AS position, label, note, prompt_text, example_result_id AS example_media_id
FROM public.prompts_steps WHERE _parent_id NOT IN (SELECT prompt_id FROM draft_source)
UNION ALL
SELECT d.prompt_id, t._order, t.label, t.note, t.prompt_text, t.example_result_id
FROM draft_source d JOIN public._prompts_v_version_steps t ON t._parent_id = d.version_id;

CREATE TEMP VIEW src_prompt_examples AS
SELECT _parent_id AS prompt_id, _order AS position, image_id AS media_id, note
FROM public.prompts_example_results WHERE _parent_id NOT IN (SELECT prompt_id FROM draft_source)
UNION ALL
SELECT d.prompt_id, t._order, t.image_id, t.note
FROM draft_source d JOIN public._prompts_v_version_example_results t ON t._parent_id = d.version_id;

CREATE TEMP VIEW src_prompt_faqs AS
SELECT _parent_id AS prompt_id, _order AS position, question, answer
FROM public.prompts_faqs WHERE _parent_id NOT IN (SELECT prompt_id FROM draft_source)
UNION ALL
SELECT d.prompt_id, t._order, t.question, t.answer
FROM draft_source d JOIN public._prompts_v_version_faqs t ON t._parent_id = d.version_id;

CREATE TEMP VIEW src_prompt_related AS
SELECT parent_id AS prompt_id, "order" AS position, prompts_id AS related_prompt_id
FROM public.prompts_rels
WHERE path = 'similarPrompts' AND prompts_id IS NOT NULL AND parent_id NOT IN (SELECT prompt_id FROM draft_source)
UNION ALL
SELECT d.prompt_id, r."order", r.prompts_id
FROM draft_source d JOIN public._prompts_v_rels r ON r.parent_id = d.version_id
WHERE r.path = 'version.similarPrompts' AND r.prompts_id IS NOT NULL;

CREATE TEMP VIEW src_saved_prompts AS
SELECT parent_id AS customer_id, prompts_id AS prompt_id, COALESCE(min("order"), 0) AS position
FROM public.customers_rels
WHERE path = 'savedPrompts' AND prompts_id IS NOT NULL
GROUP BY parent_id, prompts_id;
