import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ActionForm, ConfirmForm, SubmitButton } from '@/components/dashboard/ui'
import { approveSubmissionAction, deleteSubmissionAction, rejectSubmissionAction } from '@/lib/admin/actions/inbox'
import { formatWhen, readId } from '@/lib/admin/http'
import { getSubmission } from '@/lib/admin/inbox'
import { requireAdmin } from '@/lib/admin/session'
import { mailtoHref } from '@/lib/email'

export const metadata: Metadata = { title: 'Submission' }

export default async function SubmissionPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin()
  const sent = await getSubmission(readId((await params).id))
  if (!sent) notFound()
  const hidden = { id: String(sent.id) }

  return (
    <>
      <header className="dash-pagehead">
        <div>
          <p className="dash-kicker">Submission</p>
          <h1>{sent.title}</h1>
          <p className="dash-lead">
            {[sent.category, sent.tool, sent.style, sent.isChain ? 'Chain' : 'Single prompt', formatWhen(sent.createdAt)].filter(Boolean).join(' · ')}
          </p>
        </div>
        <Link href="/admin/submissions/">All submissions</Link>
      </header>

      <div className="dash-stack">
        {sent.email ? (
          <p>
            From {mailtoHref(sent.email) ? <a href={mailtoHref(sent.email)!}>{sent.email}</a> : sent.email}
          </p>
        ) : (
          <p className="dash-hint">No email address was given.</p>
        )}
        <pre className="dash-panel dash-message">{sent.promptText}</pre>
        {sent.imageId ? (
          // eslint-disable-next-line @next/next/no-img-element -- private, served only to a signed-in admin
          <img className="dash-submission-image" src={`/admin/api/submission-image/${sent.imageId}/`} alt={`Example sent with ${sent.title}`} />
        ) : null}

        {sent.state === 'pending' ? (
          <div className="dash-row-actions">
            <ActionForm action={approveSubmissionAction}>
              <input type="hidden" name="id" value={sent.id} />
              <SubmitButton pendingLabel="Making the draft…">Approve as draft</SubmitButton>
            </ActionForm>
            <ConfirmForm action={rejectSubmissionAction} message="Turn this down? Its image is deleted." label="Turn down" hidden={hidden} />
          </div>
        ) : (
          <p>
            {sent.state === 'approved' ? 'Approved.' : 'Turned down.'}{' '}
            {sent.promptId ? <Link href={`/admin/prompts/${sent.promptId}/`}>Open the prompt</Link> : null}
          </p>
        )}
        <ConfirmForm action={deleteSubmissionAction} message="Delete this submission permanently?" label="Delete submission" hidden={hidden} />
      </div>
    </>
  )
}
