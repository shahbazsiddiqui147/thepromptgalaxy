import type { Metadata } from 'next'
import { changePasswordAction } from '@/lib/admin/actions/auth'
import { requireAdmin } from '@/lib/admin/session'
import { MIN_PASSWORD } from '@/lib/admin/people'
import { ActionForm, SubmitButton } from '@/components/dashboard/ui'

export const metadata: Metadata = { title: 'My password' }

export default async function PasswordPage() {
  const user = await requireAdmin()
  return (
    <>
      <header className="dash-pagehead">
        <div>
          <p className="dash-kicker">{user.email}</p>
          <h1>My password</h1>
          <p className="dash-lead">Changing it signs you out on every other device.</p>
        </div>
      </header>
      <ActionForm action={changePasswordAction} className="dash-stack dash-panel" clearWhenDone>
        <div className="field">
          <label htmlFor="pw-current">Current password</label>
          <input id="pw-current" className="input" name="current" type="password" autoComplete="current-password" required />
        </div>
        <div className="field">
          <label htmlFor="pw-next">New password</label>
          <input id="pw-next" className="input" name="next" type="password" autoComplete="new-password" minLength={MIN_PASSWORD} required />
        </div>
        <div className="field">
          <label htmlFor="pw-again">New password again</label>
          <input id="pw-again" className="input" name="again" type="password" autoComplete="new-password" minLength={MIN_PASSWORD} required />
        </div>
        <SubmitButton>Change password</SubmitButton>
      </ActionForm>
    </>
  )
}
