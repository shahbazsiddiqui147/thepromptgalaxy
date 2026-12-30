import Link from 'next/link'
import { notFound } from 'next/navigation'
import { GuideView } from '@/components/site/GuideView'
import { readId } from '@/lib/admin/http'
import { requireAdmin } from '@/lib/admin/session'
import { findGuideForPreview } from '@/lib/guides'

export default async function GuidePreviewPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin()
  const id = readId((await params).id)
  const guide = await findGuideForPreview(id)
  if (!guide) notFound()

  return (
    <>
      <p style={{ margin: 0, padding: '10px 16px', background: 'var(--color-text)', color: 'var(--color-bg)', fontSize: 13 }}>
        Preview of the last saved version. Only signed-in admins can see this page.{' '}
        <Link href={`/admin/guides/${id}/`} style={{ color: 'inherit', textDecoration: 'underline' }}>
          Back to the editor
        </Link>
      </p>
      <main>
        <GuideView guide={guide} />
      </main>
    </>
  )
}
