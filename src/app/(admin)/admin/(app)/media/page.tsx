import type { Metadata } from 'next'
import Link from 'next/link'
import { removeMedia, updateMediaAlt } from '@/lib/admin/actions/records'
import { formatBytes, formatWhen, one, readPage, type SearchParams } from '@/lib/admin/http'
import { requireAdmin } from '@/lib/admin/session'
import { listMedia } from '@/lib/media/library'
import { MediaDropzone } from '@/components/dashboard/MediaDropzone'
import { Pager } from '@/components/dashboard/Pager'
import { ActionForm, ConfirmForm, SavedNote, SubmitButton } from '@/components/dashboard/ui'

export const metadata: Metadata = { title: 'Media' }

export default async function MediaPage({ searchParams }: { searchParams: SearchParams }) {
  await requireAdmin()
  const params = await searchParams
  const q = one(params.q).trim()
  const result = await listMedia({ q, page: readPage(params.page) })

  return (
    <>
      <header className="dash-pagehead">
        <div>
          <p className="dash-kicker">Library</p>
          <h1>Media</h1>
          <p className="dash-lead">Uploads and alt text. An image that a page shows can’t be deleted.</p>
        </div>
      </header>
      <SavedNote deleted={one(params.deleted)} />
      <MediaDropzone />
      <form className="dash-filters" method="get" action="/admin/media/">
        <input id="dash-search" className="input" name="q" defaultValue={q} placeholder="Search alt text or filename" aria-label="Search media" />
        <button className="btn btn-secondary" type="submit">
          Search
        </button>
        {q ? <Link href="/admin/media/">Clear</Link> : null}
      </form>
      <div className="dash-media-grid">
        {result.docs.map((item) => (
          <article key={item.id} className="dash-media-card">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={item.thumb} alt={item.alt} />
            <strong>{item.filename}</strong>
            <p className="dash-hint">
              {formatBytes(item.filesize)}
              {item.width && item.height ? ` · ${item.width}×${item.height}` : ''} · {formatWhen(item.createdAt)}
            </p>
            <ActionForm action={updateMediaAlt}>
              <input type="hidden" name="id" value={item.id} />
              <label className="dash-hint" htmlFor={`alt-${item.id}`}>
                Alt text
              </label>
              <input id={`alt-${item.id}`} className="input" name="alt" defaultValue={item.alt} required />
              <SubmitButton className="btn btn-secondary">Save alt</SubmitButton>
            </ActionForm>
            <ConfirmForm action={removeMedia} message="Delete this image and its smaller copies?" label="Delete" hidden={{ id: String(item.id) }} />
          </article>
        ))}
      </div>
      {result.docs.length === 0 ? <p>No images match.</p> : null}
      <Pager page={result.page} totalPages={result.totalPages} totalDocs={result.totalDocs} pathname="/admin/media/" params={{ q }} />
    </>
  )
}
