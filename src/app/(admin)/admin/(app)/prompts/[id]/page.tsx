import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { editorChoices } from '@/lib/admin/editor'
import { one, readId, type SearchParams } from '@/lib/admin/http'
import { loadPrompt } from '@/lib/admin/prompts'
import { requireAdmin } from '@/lib/admin/session'
import { PromptEditor } from '@/components/dashboard/PromptEditor'

export const metadata: Metadata = { title: 'Edit prompt' }

export default async function EditPromptPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: SearchParams }) {
  await requireAdmin()
  const id = readId((await params).id)
  const [prompt, choices] = await Promise.all([loadPrompt(id), editorChoices()])
  if (!prompt) notFound()

  return (
    <>
      <header className="dash-pagehead">
        <div>
          <p className="dash-kicker">Prompts</p>
          <h1>{prompt.input.title || 'Edit prompt'}</h1>
        </div>
      </header>
      <PromptEditor key={id} prompt={prompt} saved={one((await searchParams).saved) === '1'} {...choices} />
    </>
  )
}
