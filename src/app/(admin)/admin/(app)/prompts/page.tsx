import type { Metadata } from 'next'
import Link from 'next/link'
import { one, optionalId, readPage, type SearchParams } from '@/lib/admin/http'
import { listPrompts } from '@/lib/admin/prompts'
import { requireAdmin } from '@/lib/admin/session'
import * as taxonomy from '@/lib/admin/taxonomy'
import { Pager } from '@/components/dashboard/Pager'
import { PromptTable } from '@/components/dashboard/PromptTable'
import { SavedNote } from '@/components/dashboard/ui'

export const metadata: Metadata = { title: 'Prompts' }

export default async function PromptsPage({ searchParams }: { searchParams: SearchParams }) {
  await requireAdmin()
  const params = await searchParams
  const q = one(params.q).trim()
  const status = one(params.status)
  const subject = one(params.subject)
  const artStyle = one(params.artStyle)
  const [result, subjects, styles] = await Promise.all([
    listPrompts({ q, status, categoryId: optionalId(subject) ?? undefined, styleId: optionalId(artStyle) ?? undefined, page: readPage(params.page) }),
    taxonomy.list('subjects'),
    taxonomy.list('art-styles'),
  ])

  return (
    <>
      <header className="dash-pagehead">
        <div>
          <p className="dash-kicker">Content</p>
          <h1>Prompts</h1>
          <p className="dash-lead">Search, filter, and open the editor. Press / to focus search.</p>
        </div>
        <Link className="btn btn-primary" href="/admin/prompts/new/">
          New prompt
        </Link>
      </header>
      <SavedNote deleted={one(params.deleted)} />
      <form className="dash-filters" method="get" action="/admin/prompts/">
        <input id="dash-search" className="input" name="q" defaultValue={q} placeholder="Search titles" aria-label="Search titles" />
        <select className="input" name="status" defaultValue={status} aria-label="Status">
          <option value="">Any status</option>
          <option value="published">Published</option>
          <option value="draft">Draft</option>
        </select>
        <select className="input" name="subject" defaultValue={subject} aria-label="Subject">
          <option value="">Any subject</option>
          {subjects.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </select>
        <select className="input" name="artStyle" defaultValue={artStyle} aria-label="Art style">
          <option value="">Any art style</option>
          {styles.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </select>
        <button className="btn btn-secondary" type="submit">
          Apply
        </button>
        {q || status || subject || artStyle ? <a href="/admin/prompts/">Clear</a> : null}
      </form>
      <PromptTable prompts={result.docs} />
      <Pager page={result.page} totalPages={result.totalPages} totalDocs={result.totalDocs} pathname="/admin/prompts/" params={{ q, status, subject, artStyle }} />
    </>
  )
}
