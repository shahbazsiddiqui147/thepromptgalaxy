import type { Metadata } from 'next'
import Link from 'next/link'
import { Pager } from '@/components/dashboard/Pager'
import { ConfirmForm, SubmitButton } from '@/components/dashboard/ui'
import { deleteMessageAction, setMessageStateAction } from '@/lib/admin/actions/inbox'
import { formatWhen, one, readPage, type SearchParams } from '@/lib/admin/http'
import { listMessages, MESSAGE_STATES, type MessageState } from '@/lib/admin/inbox'
import { requireAdmin } from '@/lib/admin/session'
import { mailtoHref } from '@/lib/email'

export const metadata: Metadata = { title: 'Messages' }

const LABEL: Record<MessageState, string> = { new: 'New', read: 'Read', spam: 'Spam' }
// Where each message can go from where it is.
const MOVES: Record<MessageState, { to: MessageState; label: string }[]> = {
  new: [{ to: 'read', label: 'Mark read' }, { to: 'spam', label: 'Spam' }],
  read: [{ to: 'new', label: 'Mark unread' }, { to: 'spam', label: 'Spam' }],
  spam: [{ to: 'read', label: 'Not spam' }],
}

export default async function MessagesPage({ searchParams }: { searchParams: SearchParams }) {
  await requireAdmin()
  const params = await searchParams
  const state = MESSAGE_STATES.find((known) => known === one(params.state)) ?? 'new'
  const { docs, totalDocs, totalPages, page } = await listMessages(state, readPage(params.page))

  return (
    <>
      <header className="dash-pagehead">
        <div>
          <p className="dash-kicker">Inbox</p>
          <h1>Messages</h1>
          <p className="dash-lead">Sent through the contact page. The site sends no email, so reply from your own.</p>
        </div>
      </header>

      <nav className="dash-subtabs" aria-label="Message folders">
        {MESSAGE_STATES.map((known) => (
          <Link key={known} href={known === 'new' ? '/admin/messages/' : `/admin/messages/?state=${known}`} aria-current={known === state ? 'page' : undefined}>
            {LABEL[known]}
          </Link>
        ))}
      </nav>

      {docs.length === 0 ? <p>Nothing here.</p> : null}
      <div className="dash-stack">
        {docs.map((message) => (
          <article key={message.id} className="dash-panel dash-stack">
            <header>
              <strong>{message.name}</strong> · {mailtoHref(message.email) ? <a href={mailtoHref(message.email)!}>{message.email}</a> : message.email}
              <p className="dash-hint">
                {message.reason} · {formatWhen(message.createdAt)}
              </p>
            </header>
            <p className="dash-message">{message.message}</p>
            <div className="dash-row-actions">
              {MOVES[state].map((move) => (
                <form key={move.to} action={setMessageStateAction}>
                  <input type="hidden" name="id" value={message.id} />
                  <input type="hidden" name="state" value={move.to} />
                  <SubmitButton className="btn btn-secondary">{move.label}</SubmitButton>
                </form>
              ))}
              <ConfirmForm action={deleteMessageAction} message="Delete this message permanently?" label="Delete" hidden={{ id: String(message.id) }} />
            </div>
          </article>
        ))}
      </div>
      <Pager page={page} totalPages={totalPages} totalDocs={totalDocs} pathname="/admin/messages/" params={{ state: state === 'new' ? undefined : state }} />
    </>
  )
}
