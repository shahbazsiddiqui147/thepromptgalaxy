import { clampDescription, pageAddress, pageTitle, type SocialImage } from '@/lib/seo'
import { exampleMedia } from '@/lib/promptView'
import type { PromptRecord } from '@/lib/content/types'
import { notFound, permanentRedirect } from 'next/navigation'
import type { Metadata } from 'next'
import { PromptView } from '@/components/site/PromptView'
import { getPromptBySlug } from '@/lib/queries'

export const dynamic = 'force-dynamic'

/** The example output, previewed when the page is shared. */
function cardImage(prompt: PromptRecord): SocialImage | undefined {
  const media = exampleMedia(prompt)
  return media?.url ? { url: media.url, width: media.width ?? undefined, height: media.height ?? undefined, alt: media.alt || prompt.title } : undefined
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ subject: string; style: string; prompt: string }>
}): Promise<Metadata> {
  const { subject: subjectSlug, style: styleSlug, prompt: promptSlug } = await params
  const prompt = await getPromptBySlug(promptSlug)
  if (!prompt) return {}

  const { category: subject, style: artStyle } = prompt
  if (subject.slug !== subjectSlug || artStyle.slug !== styleSlug) return {}

  return {
    title: pageTitle(prompt.seoTitle || prompt.title),
    description: clampDescription(prompt.seoDescription || prompt.quickAnswer || prompt.blurb),
    ...pageAddress(`/${subject.slug}/${artStyle.slug}/${prompt.slug}/`, cardImage(prompt)),
  }
}

export default async function PromptPage({
  params,
}: {
  params: Promise<{ subject: string; style: string; prompt: string }>
}) {
  const { subject: subjectSlug, style: styleSlug, prompt: promptSlug } = await params
  const prompt = await getPromptBySlug(promptSlug)
  if (!prompt) notFound()

  const { category: subject, style: artStyle } = prompt
  // The slug is unique and permanent, so a request with the wrong category or
  // style segments means the prompt was moved: send it to its current URL
  // instead of a 404 (keeps old links and search results working).
  if (subject.slug !== subjectSlug || artStyle.slug !== styleSlug) {
    permanentRedirect(`/${subject.slug}/${artStyle.slug}/${prompt.slug}/`)
  }

  return <PromptView prompt={prompt} />
}
