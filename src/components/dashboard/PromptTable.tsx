import Link from 'next/link'
import type { PromptListItem } from '@/lib/admin/prompts'
import { formatRelativeTime } from '@/lib/formatRelativeTime'

export function PromptTable({ prompts }: { prompts: PromptListItem[] }) {
  return (
    <div className="dash-table-wrap">
      <table className="dash-table">
        <thead>
          <tr>
            <th>Cover</th>
            <th>Title</th>
            <th>Subject</th>
            <th>Style</th>
            <th>Status</th>
            <th>Updated</th>
          </tr>
        </thead>
        <tbody>
          {prompts.length === 0 ? (
            <tr>
              <td colSpan={6}>No prompts match.</td>
            </tr>
          ) : (
            prompts.map((prompt) => (
              <tr key={prompt.id}>
                <td data-label="Cover">
                  {prompt.thumb ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img className="dash-thumb" src={prompt.thumb} alt="" />
                  ) : (
                    <span className="dash-thumb" />
                  )}
                </td>
                <td data-label="Title">
                  <Link href={`/admin/prompts/${prompt.id}/`}>{prompt.title}</Link>
                  {prompt.isChain ? <span className="dash-hint"> · chain</span> : null}
                </td>
                <td data-label="Subject">{prompt.category ?? '—'}</td>
                <td data-label="Style">{prompt.style ?? '—'}</td>
                <td data-label="Status">{prompt.status === 'published' ? 'Published' : 'Draft'}</td>
                <td data-label="Updated">{formatRelativeTime(prompt.updatedAt)}</td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  )
}
