import type { Metadata } from 'next'
import Link from 'next/link'
import { one, readPage, type SearchParams } from '@/lib/admin/http'
import { listPrompts } from '@/lib/admin/prompts'
import { requireAdmin } from '@/lib/admin/session'
import { Pager } from '@/components/dashboard/Pager'
import { PromptTable } from '@/components/dashboard/PromptTable'

export const metadata: Metadata = { title: 'Chains' }

export default async function ChainsPage({ searchParams }: { searchParams: SearchParams }) {
  await requireAdmin()
  const params = await searchParams
  const q = one(params.q).trim()
  const result = await listPrompts({ q, chains: true, page: readPage(params.page) })

  return (
    <>
      <header className="dash-pagehead">
        <div>
          <p className="dash-kicker">Content</p>
          <h1>Chains</h1>
          <p className="dash-lead">Prompts that run as ordered steps.</p>
        </div>
        <Link className="btn btn-primary" href="/admin/prompts/new/?type=chain">
          New chain
        </Link>
      </header>
      <form className="dash-filters" method="get" action="/admin/chains/">
        <input id="dash-search" className="input" name="q" defaultValue={q} placeholder="Search titles" aria-label="Search titles" />
        <button className="btn btn-secondary" type="submit">
          Search
        </button>
      </form>
      <PromptTable prompts={result.docs} />
      <Pager page={result.page} totalPages={result.totalPages} totalDocs={result.totalDocs} pathname="/admin/chains/" params={{ q }} />
    </>
  )
}
