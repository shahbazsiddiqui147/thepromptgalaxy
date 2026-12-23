import type { CollectionConfig } from 'payload'
import { adminOnlyWrites } from '@/lib/access'
import { autoSlugHook } from '@/lib/autoSlug'
import { revalidateTool } from '@/lib/revalidateTaxonomy'

export const Tools: CollectionConfig = {
  slug: 'tools',
  admin: {
    useAsTitle: 'name',
    defaultColumns: ['name', 'slug', 'vendor', 'active'],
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
        revalidateTool(req, doc.slug, previousDoc?.slug)
      },
    ],
    afterDelete: [
      ({ doc, req }) => {
        revalidateTool(req, doc.slug)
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
          admin: { readOnly: true, description: 'Auto-generated from Name.' },
        },
        {
          name: 'vendor',
          type: 'text',
          admin: { description: 'e.g. OpenAI, Google, Black Forest Labs' },
        },
        {
          name: 'sortOrder',
          type: 'number',
          defaultValue: 0,
        },
      ],
    },
    {
      type: 'collapsible',
      label: 'Capabilities',
      admin: {
        initCollapsed: false,
        components: { Label: '/components/admin/CardLabel#CardLabel' },
      },
      fields: [
        {
          name: 'supportsReferenceImage',
          type: 'checkbox',
          defaultValue: true,
          admin: { description: 'Whether this tool accepts an uploaded reference image natively — gates which prompts show it as compatible.' },
        },
        {
          name: 'supportsChains',
          type: 'checkbox',
          defaultValue: false,
          admin: { description: 'Whether this tool has session/context memory across turns (needed for chain-type prompts).' },
        },
        {
          name: 'active',
          type: 'checkbox',
          defaultValue: true,
          admin: { description: 'Uncheck to hide a deprecated tool from filters without deleting its history.' },
        },
      ],
    },
  ],
}
