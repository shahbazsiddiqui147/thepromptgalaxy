import type { Metadata } from 'next'
import Link from 'next/link'
import { Pager } from '@/components/dashboard/Pager'
import { SavedNote } from '@/components/dashboard/ui'
import { formatWhen, one, readPage, type SearchParams } from '@/lib/admin/http'
import { listSubmissions, SUBMISSION_STATES, type SubmissionState } from '@/lib/admin/inbox'
import { requireAdmin } from '@/lib/admin/session'

export const metadata: Metadata = { title: 'Submissions' }

const LABEL: Record<SubmissionState, string> = { pending: 'Waiting', approved: 'Approved', rejected: 'Turned down' }

export default async function SubmissionsPage({ searchParams }: { searchParams: SearchParams }) {
  await requireAdmin()
  const params = await searchParams
  const state = SUBMISSION_STATES.find((known) => known === one(params.state)) ?? 'pending'
  const { docs, totalDocs, totalPages, page } = await listSubmissions(state, readPage(params.page))

  return (
    <>
      <header className="dash-pagehead">
        <div>
          <p className="dash-kicker">Inbox</p>
          <h1>Submissions</h1>
          <p className="dash-lead">Prompts sent in by visitors. Approving one makes a draft; nothing is published by itself.</p>
        </div>
      </header>
      <SavedNote deleted={one(params.deleted)} />

      <nav className="dash-subtabs" aria-label="Submission folders">
        {SUBMISSION_STATES.map((known) => (
          <Link key={known} href={known === 'pending' ? '/admin/submissions/' : `/admin/submissions/?state=${known}`} aria-current={known === state ? 'page' : undefined}>
            {LABEL[known]}
          </Link>
        ))}
      </nav>

      <div className="dash-table-wrap">
        <table className="dash-table">
          <thead>
            <tr>
              <th>Title</th>
              <th>Subject</th>
              <th>Tool</th>
              <th>Sent</th>
            </tr>
          </thead>
          <tbody>
            {docs.length === 0 ? (
              <tr>
                <td colSpan={4}>Nothing here.</td>
              </tr>
            ) : (
              docs.map((sent) => (
                <tr key={sent.id}>
                  <td data-label="Title">
                    <Link href={`/admin/submissions/${sent.id}/`}>{sent.title}</Link>
                  </td>
                  <td data-label="Subject">{sent.category ?? '—'}</td>
                  <td data-label="Tool">{sent.tool ?? '—'}</td>
                  <td data-label="Sent">{formatWhen(sent.createdAt)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      <Pager page={page} totalPages={totalPages} totalDocs={totalDocs} pathname="/admin/submissions/" params={{ state: state === 'pending' ? undefined : state }} />
    </>
  )
}
