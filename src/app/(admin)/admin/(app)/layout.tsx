import Link from 'next/link'
import { redirect } from 'next/navigation'
import { logoutAction } from '@/lib/admin/actions/auth'
import { waitingCounts } from '@/lib/admin/inbox'
import { getAdmin } from '@/lib/admin/session'
import { DashNav } from '@/components/dashboard/DashNav'

export const dynamic = 'force-dynamic'

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  // Every page and action checks the session itself too: a layout does not re-run on each navigation.
  const user = await getAdmin()
  if (!user) redirect('/admin/login/')

  const waiting = await waitingCounts()

  return (
    <>
      <input id="dash-nav" className="dash-nav-check" type="checkbox" />
      <div className="dash-shell">
        <aside className="dash-side">
          <Link href="/admin/" className="dash-brand">
            <span className="brand-mark" aria-hidden="true" />
            <span>
              <small>Studio</small>
              ThePromptGalaxy
            </span>
          </Link>
          <DashNav waiting={waiting} />
          <div className="dash-side-foot">
            <p className="dash-user">{user.name || user.email}</p>
            <Link href="/">View site</Link>
            <form action={logoutAction}>
              <button className="btn btn-secondary" type="submit">
                Log out
              </button>
            </form>
          </div>
        </aside>
        <div className="dash-main">
          <div className="dash-topbar">
            <label className="btn btn-secondary dash-menu-btn" htmlFor="dash-nav">
              Menu
              {waiting.messages + waiting.submissions > 0 ? (
                <span className="dash-count" aria-label={`${waiting.messages + waiting.submissions} waiting`}>
                  {waiting.messages + waiting.submissions}
                </span>
              ) : null}
            </label>
            <strong>Studio</strong>
          </div>
          <label className="dash-scrim" htmlFor="dash-nav" aria-hidden="true" />
          {children}
        </div>
      </div>
    </>
  )
}
