import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { JsonLd } from '@/components/JsonLd'
import { GuideView } from '@/components/site/GuideView'
import { getGuideBySlug, type Guide } from '@/lib/guides'
import { articleSchema, guideMeta, pageAddress, type SocialImage } from '@/lib/seo'

export const dynamic = 'force-dynamic'

type Props = { params: Promise<{ slug: string }> }

function cardImage(guide: Guide): SocialImage | undefined {
  const { cover } = guide
  return cover ? { url: cover.url, width: cover.width ?? undefined, height: cover.height ?? undefined, alt: cover.alt || guide.title } : undefined
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const guide = await getGuideBySlug((await params).slug)
  if (!guide) return {}
  return { ...guideMeta(guide), ...pageAddress(`/guides/${guide.slug}/`, cardImage(guide), 'article') }
}

export default async function GuidePage({ params }: Props) {
  const guide = await getGuideBySlug((await params).slug)
  if (!guide) notFound()

  return (
    <>
      <JsonLd
        data={articleSchema({
          path: `/guides/${guide.slug}/`,
          title: guide.title,
          description: guideMeta(guide).description,
          image: guide.cover?.url ?? null,
          publishedAt: guide.publishedAt,
          updatedAt: guide.updatedAt,
          author: guide.author,
        })}
      />
      <GuideView guide={guide} />
    </>
  )
}
