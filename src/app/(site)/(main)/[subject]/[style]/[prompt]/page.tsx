import { clampDescription, pageTitle } from '@/lib/seo'
import { notFound, permanentRedirect } from 'next/navigation'
import type { Metadata } from 'next'
import { PromptView } from '@/components/site/PromptView'
import { getPromptBySlug } from '@/lib/queries'

export const dynamic = 'force-dynamic'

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
    alternates: { canonical: `https://thepromptgalaxy.com/${subject.slug}/${artStyle.slug}/${prompt.slug}/` },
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
