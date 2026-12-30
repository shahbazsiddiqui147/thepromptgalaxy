import Image from 'next/image'
import Link from 'next/link'
import type { GuideCard } from '@/lib/guides'

export function GuideGrid({ guides }: { guides: GuideCard[] }) {
  return (
    <div className="guide-grid">
      {guides.map((guide) => (
        <Link key={guide.id} href={`/guides/${guide.slug}/`} className="guide-tile">
          {guide.cover && (
            <span className="guide-tile-media">
              <Image src={guide.cover.card?.url ?? guide.cover.url} alt={guide.cover.alt || guide.title} fill sizes="(max-width: 800px) 100vw, 33vw" />
            </span>
          )}
          <span className="guide-tile-title">{guide.title}</span>
          <span className="guide-tile-summary">{guide.summary}</span>
        </Link>
      ))}
    </div>
  )
}

/** A row of guides under another page. Renders nothing when there are none. */
export function GuideStrip({ heading, guides }: { heading: string; guides: GuideCard[] }) {
  if (guides.length === 0) return null
  return (
    <section className="page-pad guide-strip">
      <h2>{heading}</h2>
      <GuideGrid guides={guides} />
    </section>
  )
}
