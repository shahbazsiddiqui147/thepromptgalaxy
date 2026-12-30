import type { Metadata } from 'next'
import Image from 'next/image'
import { notFound } from 'next/navigation'
import { Breadcrumbs } from '@/components/Breadcrumbs'
import { JsonLd } from '@/components/JsonLd'
import { GuideGrid } from '@/components/site/GuideStrip'
import { getAuthorBySlug } from '@/lib/guides'
import { clampDescription, hubRobots, pageAddress, pageTitle, profileSchema } from '@/lib/seo'

export const dynamic = 'force-dynamic'

type Props = { params: Promise<{ slug: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const author = await getAuthorBySlug((await params).slug)
  if (!author) return {}
  return {
    title: pageTitle(`${author.name}, author`),
    description: clampDescription(author.bio || `Guides to AI photo prompts written by ${author.name} for The Prompt Galaxy.`),
    robots: hubRobots(author.guides.length, {}),
    ...pageAddress(`/authors/${author.slug}/`),
  }
}

export default async function AuthorPage({ params }: Props) {
  const author = await getAuthorBySlug((await params).slug)
  if (!author) notFound()
  const avatar = author.avatar ? (author.avatar.card ?? author.avatar) : null

  return (
    <div className="page-pad guide-index">
      <JsonLd data={profileSchema({ name: author.name, slug: author.slug, bio: author.bio, image: author.avatar?.url ?? null })} />
      <Breadcrumbs
        crumbs={[
          { label: 'Home', href: '/' },
          { label: author.name, href: `/authors/${author.slug}/` },
        ]}
      />
      <div className="guide-author">
        {avatar && <Image src={avatar.url} alt={author.name} width={avatar.width || 400} height={avatar.height || 400} sizes="80px" />}
        <div>
          <h1>{author.name}</h1>
          {author.bio && <p>{author.bio}</p>}
        </div>
      </div>
      <h2>Guides by {author.name}</h2>
      {author.guides.length === 0 ? <p className="empty-state">No guides published yet.</p> : <GuideGrid guides={author.guides} />}
    </div>
  )
}
