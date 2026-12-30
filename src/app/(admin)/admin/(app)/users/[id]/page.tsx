import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { deleteUserAction, saveUserAction } from '@/lib/admin/actions/users'
import { one, readId, type SearchParams } from '@/lib/admin/http'
import { getUser } from '@/lib/admin/people'
import { requireAdmin } from '@/lib/admin/session'
import { MIN_PASSWORD } from '@/lib/admin/people'
import { ActionForm, ConfirmForm, SavedNote, SubmitButton } from '@/components/dashboard/ui'

export const metadata: Metadata = { title: 'Edit user' }

export default async function EditUserPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: SearchParams }) {
  const me = await requireAdmin()
  const doc = await getUser(readId((await params).id))
  if (!doc) notFound()
  const query = await searchParams

  return (
    <>
      <header className="dash-pagehead">
        <div>
          <p className="dash-kicker">Users</p>
          <h1>{doc.email}</h1>
        </div>
        <Link href="/admin/users/">All users</Link>
      </header>
      <SavedNote saved={one(query.saved)} />
      <ActionForm action={saveUserAction} className="dash-stack dash-panel" formKey={`${doc.email}-${doc.name}`}>
        <input type="hidden" name="id" value={doc.id} />
        <div className="field">
          <label htmlFor="user-email">Email</label>
          <input id="user-email" className="input" name="email" type="email" defaultValue={doc.email} required />
        </div>
        <div className="field">
          <label htmlFor="user-name">Name</label>
          <input id="user-name" className="input" name="name" defaultValue={doc.name ?? ''} />
        </div>
        {me.id === doc.id ? (
          <p className="dash-hint">
            Change your own password on <Link href="/admin/password/">My password</Link>.
          </p>
        ) : (
          <div className="field">
            <label htmlFor="user-password">New password</label>
            <input id="user-password" className="input" name="password" type="password" autoComplete="new-password" minLength={MIN_PASSWORD} placeholder="Leave blank to keep the current password" />
          </div>
        )}
        <SubmitButton>Save</SubmitButton>
      </ActionForm>
      {me.id !== doc.id ? (
        <div style={{ marginTop: 16 }}>
          <ConfirmForm action={deleteUserAction} message={`Delete ${doc.email}?`} label="Delete admin" hidden={{ id: String(doc.id) }} />
        </div>
      ) : (
        <p className="dash-hint">You can’t delete the account you’re signed in with.</p>
      )}
    </>
  )
}
