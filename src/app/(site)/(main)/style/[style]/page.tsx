import { filterRobots } from '@/lib/seo'
import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import { getArtStyleBySlug, getPromptsByArtStyle } from '@/lib/queries'
import { ArchiveListing } from '@/components/ArchiveListing'

export const dynamic = 'force-dynamic'

export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Promise<{ style: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}): Promise<Metadata> {
  const { style: styleSlug } = await params
  const artStyle = await getArtStyleBySlug(styleSlug)
  if (!artStyle) return {}
  return {
    title: artStyle.name,
    robots: filterRobots(await searchParams),
    description: `Every prompt tagged with the ${artStyle.name} art style, across all subjects.`,
    alternates: { canonical: `https://thepromptgalaxy.com/style/${artStyle.slug}/` },
  }
}

export default async function StylePage({ params }: { params: Promise<{ style: string }> }) {
  const { style: styleSlug } = await params
  const artStyle = await getArtStyleBySlug(styleSlug)
  if (!artStyle) notFound()

  const prompts = await getPromptsByArtStyle(artStyle.id)

  return (
    <ArchiveListing
      title={artStyle.name}
      intro={`Every prompt tagged with the ${artStyle.name} art style, across all subjects.`}
      prompts={prompts}
      crumbs={[
        { label: 'Home', href: '/' },
        { label: artStyle.name, href: `/style/${artStyle.slug}/` },
      ]}
      canonicalUrl={`https://thepromptgalaxy.com/style/${artStyle.slug}/`}
    />
  )
}
