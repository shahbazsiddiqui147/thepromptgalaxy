import { JsonLd } from '@/components/JsonLd'
import { STATIC_PAGES, hubSchema } from '@/lib/seo'
import { toolPickEvent } from '@/lib/analytics/events'
import Link from 'next/link'
import type { Metadata } from 'next'
import { getTools } from '@/lib/queries'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  ...STATIC_PAGES['/tool/'],
  alternates: { canonical: 'https://thepromptgalaxy.com/tool/' },
}

export default async function ToolHubPage() {
  const tools = await getTools()

  return (
    <div className="page-pad" style={{ paddingTop: 40, paddingBottom: 56 }}>
      <JsonLd
        data={hubSchema({
          path: '/tool/',
          name: 'Tools',
          description: STATIC_PAGES['/tool/'].description,
          crumbs: [{ name: 'Tools', path: '/tool/' }],
          items: tools.map((item) => ({ name: item.name, path: `/tool/${item.slug}/` })),
        })}
      />
      <span className="kicker">By tool</span>
      <h1 style={{ fontSize: 'clamp(40px, 6vw, 64px)', letterSpacing: '-0.03em', margin: '8px 0 20px' }}>Tools</h1>
      <h2 style={{ fontSize: 17, letterSpacing: 'normal', margin: '0 0 12px' }}>All AI tools</h2>
      <div style={{ borderTop: '2px solid var(--color-text)' }}>
        {tools.length === 0 && <p className="empty-state">No tools published yet.</p>}
        {tools.map((tool, index) => (
          <Link key={tool.id} href={`/tool/${tool.slug}/`} data-track={toolPickEvent(tool.slug)} className="door-row" style={{ textDecoration: 'none' }}>
            <span style={{ fontSize: 12, fontWeight: 800, color: 'var(--color-accent)' }}>{String(index + 1).padStart(2, '0')}</span>
            <span style={{ fontSize: 22, fontWeight: 800 }}>{tool.name}</span>
            <span />
            <span>→</span>
          </Link>
        ))}
      </div>
    </div>
  )
}
