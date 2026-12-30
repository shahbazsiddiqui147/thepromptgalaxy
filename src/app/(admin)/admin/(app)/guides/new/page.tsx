import type { Metadata } from 'next'
import { emptyGuide, listAuthors, listGuides } from '@/lib/admin/guides'
import { requireAdmin } from '@/lib/admin/session'
import { GuideEditor } from '@/components/dashboard/GuideEditor'

export const metadata: Metadata = { title: 'New guide' }

export default async function NewGuidePage() {
  await requireAdmin()
  const [authors, guides] = await Promise.all([listAuthors(), listGuides()])

  return (
    <>
      <header className="dash-pagehead">
        <div>
          <p className="dash-kicker">Guides</p>
          <h1>New guide</h1>
          <p className="dash-lead">A title is enough to save a draft. Publishing also needs a summary, cover, author and body.</p>
        </div>
      </header>
      <GuideEditor
        guide={{ slug: null, status: 'draft', input: emptyGuide(), media: [], prompts: [], related: [] }}
        authors={authors}
        others={guides}
      />
    </>
  )
}
