import type { CollectionConfig } from 'payload'
import { adminOnlyWrites } from '@/lib/access'
import { autoSlugHook } from '@/lib/autoSlug'
import { revalidateSubject } from '@/lib/revalidateTaxonomy'

// Admin controls the Subject list here — adding "Wedding" or "Pets" later
// requires zero code changes, just a new entry in this collection.
export const Subjects: CollectionConfig = {
  slug: 'subjects',
  admin: {
    useAsTitle: 'name',
    defaultColumns: ['name', 'slug', 'colorHex', 'sortOrder'],
    group: 'Taxonomy',
  },
  access: {
    read: () => true,
    ...adminOnlyWrites,
  },
  hooks: {
    beforeValidate: [autoSlugHook('name')],
    afterChange: [
      ({ doc, previousDoc, req }) => {
        revalidateSubject(req, doc.slug, previousDoc?.slug)
      },
    ],
    afterDelete: [
      ({ doc, req }) => {
        revalidateSubject(req, doc.slug)
      },
    ],
  },
  fields: [
    {
      type: 'collapsible',
      label: 'Details',
      admin: {
        initCollapsed: false,
        components: { Label: '/components/admin/CardLabel#CardLabel' },
      },
      fields: [
        {
          name: 'name',
          type: 'text',
          required: true,
          unique: true,
          admin: { components: { Cell: '/components/admin/RowActions#RowActions' } },
        },
        {
          name: 'slug',
          type: 'text',
          unique: true,
          admin: { readOnly: true, description: 'Auto-generated from Name. URL-safe identifier, e.g. "real-estate"' },
        },
        {
          name: 'description',
          type: 'textarea',
          admin: { description: 'Shown on the subject landing page for SEO/AEO.' },
        },
        {
          name: 'colorHex',
          type: 'text',
          admin: { description: 'Hex color used for this subject’s tag/dot in the UI, e.g. #C9A227' },
        },
        {
          name: 'sortOrder',
          type: 'number',
          defaultValue: 0,
          admin: { description: 'Controls display order in the filter row.' },
        },
      ],
    },
    {
      type: 'collapsible',
      label: 'Icon',
      admin: {
        initCollapsed: false,
        components: { Label: '/components/admin/CardLabel#CardLabel' },
      },
      fields: [
        {
          name: 'icon',
          type: 'upload',
          relationTo: 'media',
        },
      ],
    },
  ],
}
