import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { formatWhen, readId } from '@/lib/admin/http'
import { getCustomer } from '@/lib/admin/people'
import { requireAdmin } from '@/lib/admin/session'

export const metadata: Metadata = { title: 'Customer' }

export default async function CustomerPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin()
  const customer = await getCustomer(readId((await params).id))
  if (!customer) notFound()

  return (
    <>
      <header className="dash-pagehead">
        <div>
          <p className="dash-kicker">Customers</p>
          <h1>{customer.name}</h1>
          <p className="dash-lead">
            {customer.email} · joined {formatWhen(customer.createdAt)}
          </p>
        </div>
        <Link href="/admin/customers/">All customers</Link>
      </header>
      <section className="dash-panel">
        <h2>Saved prompts</h2>
        {customer.saved.length === 0 ? <p>None saved.</p> : null}
        <ul>
          {customer.saved.map((prompt) => (
            <li key={prompt.id}>
              <Link href={`/admin/prompts/${prompt.id}/`}>{prompt.title}</Link>
              <span className="dash-hint"> {prompt.status === 'published' ? 'Published' : 'Draft'}</span>
            </li>
          ))}
        </ul>
      </section>
    </>
  )
}
