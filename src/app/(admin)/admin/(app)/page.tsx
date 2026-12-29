import Link from 'next/link'
import { count, eq } from 'drizzle-orm'
import { getDb } from '@/db/client'
import { categories, contentTypes, customers, media, prompts, styles, tools, users } from '@/db/schema'
import { formatWhen } from '@/lib/admin/http'
import { waitingCounts } from '@/lib/admin/inbox'
import { listPrompts } from '@/lib/admin/prompts'
import { requireAdmin } from '@/lib/admin/session'
import { formatRelativeTime } from '@/lib/formatRelativeTime'

export const metadata = { title: 'Home' }

async function counts() {
  const db = getDb()
  const total = async (query: Promise<{ total: number }[]>) => (await query)[0].total
  const n = { total: count() }
  return Promise.all([
    total(db.select(n).from(prompts).where(eq(prompts.status, 'published'))),
    total(db.select(n).from(prompts).where(eq(prompts.status, 'draft'))),
    total(db.select(n).from(media)),
    total(db.select(n).from(categories)),
    total(db.select(n).from(styles)),
    total(db.select(n).from(tools)),
    total(db.select(n).from(contentTypes)),
    total(db.select(n).from(customers)),
    total(db.select(n).from(users)),
  ])
}

export default async function HomePage() {
  const user = await requireAdmin()
  const [[published, drafts, images, subjects, artStyles, toolCount, types, customerCount, admins], recent, waiting] = await Promise.all([
    counts(),
    listPrompts({ limit: 8 }),
    waitingCounts(),
  ])

  const stats = [
    { href: '/admin/messages/', label: 'New messages', value: waiting.messages },
    { href: '/admin/submissions/', label: 'Submissions waiting', value: waiting.submissions },
    { href: '/admin/prompts/?status=published', label: 'Published', value: published },
    { href: '/admin/prompts/?status=draft', label: 'Drafts', value: drafts },
    { href: '/admin/media/', label: 'Media', value: images },
    { href: '/admin/subjects/', label: 'Subjects', value: subjects },
    { href: '/admin/art-styles/', label: 'Art styles', value: artStyles },
    { href: '/admin/tools/', label: 'Tools', value: toolCount },
    { href: '/admin/customers/', label: 'Customers', value: customerCount },
    { href: '/admin/users/', label: 'Admins', value: admins },
  ]

  return (
    <>
      <header className="dash-pagehead">
        <div>
          <p className="dash-kicker">Home</p>
          <h1>Good to see you{user.name ? `, ${user.name.split(' ')[0]}` : ''}.</h1>
          <p className="dash-lead">
            {published} published prompts, {drafts} drafts, {types} content types.
          </p>
        </div>
      </header>

      <div className="dash-actions">
        <Link className="btn btn-primary" href="/admin/prompts/new/">
          New prompt
        </Link>
        <Link className="btn btn-secondary" href="/admin/import/">
          Import a batch
        </Link>
        <Link className="btn btn-secondary" href="/admin/media/">
          Upload image
        </Link>
      </div>

      <div className="dash-stats">
        {stats.map((stat) => (
          <Link key={stat.label} className="dash-stat" href={stat.href}>
            <span>{stat.label}</span>
            <b>{stat.value}</b>
          </Link>
        ))}
      </div>

      <section>
        <header className="dash-pagehead">
          <h2 style={{ margin: 0 }}>Recent prompts</h2>
          <Link href="/admin/prompts/">All prompts</Link>
        </header>
        <div className="dash-table-wrap">
          <table className="dash-table">
            <thead>
              <tr>
                <th>Title</th>
                <th>Subject</th>
                <th>Status</th>
                <th>Updated</th>
              </tr>
            </thead>
            <tbody>
              {recent.docs.length === 0 ? (
                <tr>
                  <td colSpan={4}>No prompts yet. Create the first one.</td>
                </tr>
              ) : (
                recent.docs.map((prompt) => (
                  <tr key={prompt.id}>
                    <td data-label="Title">
                      <Link href={`/admin/prompts/${prompt.id}/`}>{prompt.title}</Link>
                    </td>
                    <td data-label="Subject">{prompt.category ?? '—'}</td>
                    <td data-label="Status">{prompt.status === 'published' ? 'Published' : 'Draft'}</td>
                    <td data-label="Updated">
                      <time dateTime={prompt.updatedAt} title={formatWhen(prompt.updatedAt)}>
                        {formatRelativeTime(prompt.updatedAt)}
                      </time>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </>
  )
}
