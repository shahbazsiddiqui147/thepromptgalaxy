import type { Metadata } from 'next'
import { GuideGrid } from '@/components/site/GuideStrip'
import { JsonLd } from '@/components/JsonLd'
import { listPublishedGuides } from '@/lib/guides'
import { hubRobots, hubSchema, pageAddress, STATIC_PAGES } from '@/lib/seo'

export const dynamic = 'force-dynamic'

export async function generateMetadata(): Promise<Metadata> {
  const guides = await listPublishedGuides()
  return { ...STATIC_PAGES['/guides/'], robots: hubRobots(guides.length, {}), ...pageAddress('/guides/') }
}

export default async function GuidesPage() {
  const guides = await listPublishedGuides()
  return (
    <div className="page-pad guide-index">
      <JsonLd
        data={hubSchema({
          path: '/guides/',
          name: 'Guides',
          description: STATIC_PAGES['/guides/'].description,
          crumbs: [{ name: 'Guides', path: '/guides/' }],
          items: guides.map((guide) => ({ name: guide.title, path: `/guides/${guide.slug}/` })),
        })}
      />
      <h1>Guides</h1>
      <p className="guide-summary">How to get better results from AI photo prompts, with the prompts to copy.</p>
      {guides.length === 0 ? <p className="empty-state">No guides published yet.</p> : <GuideGrid guides={guides} />}
    </div>
  )
}
