import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { deleteGuideAction } from '@/lib/admin/actions/guides'
import { listAuthors, listGuides, loadGuide } from '@/lib/admin/guides'
import { one, readId, type SearchParams } from '@/lib/admin/http'
import { requireAdmin } from '@/lib/admin/session'
import { GuideEditor } from '@/components/dashboard/GuideEditor'
import { ConfirmForm } from '@/components/dashboard/ui'

export const metadata: Metadata = { title: 'Edit guide' }

export default async function EditGuidePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: SearchParams }) {
  await requireAdmin()
  const id = readId((await params).id)
  const [guide, authors, guides] = await Promise.all([loadGuide(id), listAuthors(), listGuides()])
  if (!guide) notFound()

  return (
    <>
      <header className="dash-pagehead">
        <div>
          <p className="dash-kicker">Guides</p>
          <h1>{guide.input.title || 'Edit guide'}</h1>
        </div>
      </header>
      <GuideEditor key={id} guide={guide} authors={authors} others={guides.filter((item) => item.id !== id)} saved={one((await searchParams).saved) === '1'} />
      <div style={{ marginTop: 40 }}>
        <ConfirmForm action={deleteGuideAction} message="Delete this guide? Its text cannot be recovered." label="Delete guide" hidden={{ id: String(id) }} />
      </div>
    </>
  )
}
