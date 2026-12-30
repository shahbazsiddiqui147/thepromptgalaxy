import type { Metadata } from 'next'
import Link from 'next/link'
import { listGuides } from '@/lib/admin/guides'
import { formatWhen, one, type SearchParams } from '@/lib/admin/http'
import { requireAdmin } from '@/lib/admin/session'
import { SavedNote } from '@/components/dashboard/ui'

export const metadata: Metadata = { title: 'Guides' }

export default async function GuidesPage({ searchParams }: { searchParams: SearchParams }) {
  await requireAdmin()
  const [params, guides] = await Promise.all([searchParams, listGuides()])

  return (
    <>
      <header className="dash-pagehead">
        <div>
          <p className="dash-kicker">Content</p>
          <h1>Guides</h1>
          <p className="dash-lead">Long-form articles that show and link to your prompts.</p>
        </div>
        <Link className="btn btn-primary" href="/admin/guides/new/">
          New guide
        </Link>
      </header>
      <SavedNote deleted={one(params.deleted)} />
      {guides.length === 0 ? (
        <p className="dash-hint">No guides yet.</p>
      ) : (
        <div className="dash-table-wrap">
          <table className="dash-table">
            <thead>
              <tr>
                <th>Title</th>
                <th>Status</th>
                <th>Author</th>
                <th>Updated</th>
              </tr>
            </thead>
            <tbody>
              {guides.map((guide) => (
                <tr key={guide.id}>
                  <td data-label="Title">
                    <Link href={`/admin/guides/${guide.id}/`}>{guide.title || 'Untitled'}</Link>
                  </td>
                  <td data-label="Status">
                    <span className={guide.status === 'published' ? 'tag tag-accent' : 'tag tag-neutral'}>{guide.status === 'published' ? 'Published' : 'Draft'}</span>
                  </td>
                  <td data-label="Author">{guide.author ?? '—'}</td>
                  <td data-label="Updated">{formatWhen(guide.updatedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}
