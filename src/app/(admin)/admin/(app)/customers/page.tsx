import type { Metadata } from 'next'
import Link from 'next/link'
import { formatWhen, readPage, type SearchParams } from '@/lib/admin/http'
import { listCustomers } from '@/lib/admin/people'
import { requireAdmin } from '@/lib/admin/session'
import { Pager } from '@/components/dashboard/Pager'

export const metadata: Metadata = { title: 'Customers' }

export default async function CustomersPage({ searchParams }: { searchParams: SearchParams }) {
  await requireAdmin()
  const result = await listCustomers(readPage((await searchParams).page))

  return (
    <>
      <header className="dash-pagehead">
        <div>
          <p className="dash-kicker">People</p>
          <h1>Customers</h1>
          <p className="dash-lead">Public site accounts. This screen is view-only so a click here can’t change someone’s login.</p>
        </div>
      </header>
      <div className="dash-table-wrap">
        <table className="dash-table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Email</th>
              <th>Saved</th>
              <th>Joined</th>
            </tr>
          </thead>
          <tbody>
            {result.docs.length === 0 ? (
              <tr>
                <td colSpan={4}>No visitor accounts yet.</td>
              </tr>
            ) : (
              result.docs.map((customer) => (
                <tr key={customer.id}>
                  <td data-label="Name">
                    <Link href={`/admin/customers/${customer.id}/`}>{customer.name}</Link>
                  </td>
                  <td data-label="Email">{customer.email}</td>
                  <td data-label="Saved">{customer.savedCount}</td>
                  <td data-label="Joined">{formatWhen(customer.createdAt)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      <Pager page={result.page} totalPages={result.totalPages} totalDocs={result.totalDocs} pathname="/admin/customers/" params={{}} />
    </>
  )
}
