import type { Metadata } from 'next'
import { editorChoices } from '@/lib/admin/editor'
import { one, type SearchParams } from '@/lib/admin/http'
import { emptyInput } from '@/lib/admin/prompts'
import { requireAdmin } from '@/lib/admin/session'
import { PromptEditor } from '@/components/dashboard/PromptEditor'

export const metadata: Metadata = { title: 'New prompt' }

export default async function NewPromptPage({ searchParams }: { searchParams: SearchParams }) {
  await requireAdmin()
  const choices = await editorChoices()
  const chain = one((await searchParams).type) === 'chain' ? choices.contentTypes.find((type) => type.usesSteps) : undefined

  return (
    <>
      <header className="dash-pagehead">
        <div>
          <p className="dash-kicker">Prompts</p>
          <h1>{chain ? 'New chain' : 'New prompt'}</h1>
          <p className="dash-lead">Title, blurb, subject, art style, content type, and one tool are required before a draft can be stored.</p>
        </div>
      </header>
      <PromptEditor
        prompt={{ slug: null, status: 'draft', input: { ...emptyInput(), contentTypeId: chain?.id ?? null }, media: [], related: [] }}
        {...choices}
      />
    </>
  )
}
