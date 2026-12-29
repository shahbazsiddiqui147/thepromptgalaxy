import type { Metadata } from 'next'
import Link from 'next/link'
import { formatWhen, one, type SearchParams } from '@/lib/admin/http'
import { listUsers } from '@/lib/admin/people'
import { requireAdmin } from '@/lib/admin/session'
import { SavedNote } from '@/components/dashboard/ui'

export const metadata: Metadata = { title: 'Users' }

export default async function UsersPage({ searchParams }: { searchParams: SearchParams }) {
  const me = await requireAdmin()
  const params = await searchParams
  const users = await listUsers()
  const now = new Date()

  return (
    <>
      <header className="dash-pagehead">
        <div>
          <p className="dash-kicker">People</p>
          <h1>Users</h1>
          <p className="dash-lead">Admin accounts. These are separate from public customers.</p>
        </div>
        <Link className="btn btn-primary" href="/admin/users/new/">
          New admin
        </Link>
      </header>
      <SavedNote deleted={one(params.deleted)} />
      <div className="dash-table-wrap">
        <table className="dash-table">
          <thead>
            <tr>
              <th>Email</th>
              <th>Name</th>
              <th>Joined</th>
            </tr>
          </thead>
          <tbody>
            {users.map((user) => (
              <tr key={user.id}>
                <td data-label="Email">
                  <Link href={`/admin/users/${user.id}/`}>{user.email}</Link>
                  {user.id === me.id ? ' · you' : ''}
                  {user.lockedUntil && user.lockedUntil > now ? ' · locked for a few minutes' : ''}
                </td>
                <td data-label="Name">{user.name || '—'}</td>
                <td data-label="Joined">{formatWhen(user.createdAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}
