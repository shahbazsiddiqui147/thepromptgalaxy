import type { Metadata } from 'next'
import { requireAdmin } from '@/lib/admin/session'
import { ImportScreen } from '@/components/dashboard/ImportScreen'

export const metadata: Metadata = { title: 'Import' }

export default async function ImportPage() {
  await requireAdmin()
  return (
    <>
      <header className="dash-pagehead">
        <div>
          <p className="dash-kicker">Content</p>
          <h1>Import a batch</h1>
          <p className="dash-lead">
            Choose the manifest and its images, check the preview, then import. Everything arrives as a draft and nothing existing is overwritten.
          </p>
        </div>
      </header>
      <ImportScreen />
    </>
  )
}
