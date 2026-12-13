import type { CollectionBeforeValidateHook } from 'payload'

export function slugify(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
    .replace(/-+$/, '')
}

export type AutoSlugOptions = {
  /**
   * Return true to freeze the slug of an existing doc. Used for prompts so a
   * rename after the first publish never changes a live URL.
   */
  isLocked?: (originalDoc: Record<string, unknown>) => boolean
}

export function autoSlugHook(sourceField: string, options: AutoSlugOptions = {}): CollectionBeforeValidateHook {
  return async ({ data, originalDoc, req, collection }) => {
    if (originalDoc?.slug && options.isLocked?.(originalDoc)) {
      return { ...data, slug: originalDoc.slug }
    }

    // Always derive the slug from the source field on every save -- the
    // Slug field is admin.readOnly (display-only) precisely because this
    // hook owns it unconditionally now, not just as a fallback for when it
    // was left blank. A doc keeps its own slug across an unrelated re-save
    // since the uniqueness check below excludes originalDoc.id.
    const source = data?.[sourceField] ?? originalDoc?.[sourceField]
    if (source) {
      const base = slugify(source)
      let candidate = base
      let suffix = 2
      while (true) {
        const existing = await req.payload.find({
          collection: collection.slug,
          where: {
            and: [
              { slug: { equals: candidate } },
              ...(originalDoc?.id ? [{ id: { not_equals: originalDoc.id } }] : []),
            ],
          },
          limit: 1,
        })
        if (existing.totalDocs === 0) break
        candidate = `${base}-${suffix}`
        suffix++
      }
      return { ...data, slug: candidate }
    }
    return data
  }
}
