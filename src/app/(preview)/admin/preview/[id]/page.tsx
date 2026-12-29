import Link from 'next/link'
import { notFound } from 'next/navigation'
import { PromptView } from '@/components/site/PromptView'
import { readId } from '@/lib/admin/http'
import { requireAdmin } from '@/lib/admin/session'
import { findForPreview } from '@/lib/content/prompts'

export default async function PreviewPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin()
  const id = readId((await params).id)
  const prompt = await findForPreview(id)
  if (!prompt) notFound()

  return (
    <>
      <p style={{ margin: 0, padding: '10px 16px', background: 'var(--color-text)', color: 'var(--color-bg)', fontSize: 13 }}>
        Preview of the last saved version. Only signed-in admins can see this page.{' '}
        <Link href={`/admin/prompts/${id}/`} style={{ color: 'inherit', textDecoration: 'underline' }}>
          Back to the editor
        </Link>
      </p>
      <main>
        <PromptView prompt={prompt} preview />
      </main>
    </>
  )
}
