import { STATIC_PAGES } from '@/lib/seo'
import type { Metadata } from 'next'
import { getRecentPrompts, getSubjects, getTools } from '@/lib/queries'
import { toPromptCard } from '@/lib/promptView'
import { BrowseClient } from './BrowseClient'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  ...STATIC_PAGES['/browse/'],
  robots: { index: false, follow: true },
}

export default async function BrowsePage() {
  const [prompts, subjects, tools] = await Promise.all([
    getRecentPrompts(200),
    getSubjects(),
    getTools(),
  ])

  const option = ({ id, name, slug }: { id: number; name: string; slug: string }) => ({ id, name, slug })

  return <BrowseClient cards={prompts.map((prompt) => toPromptCard(prompt))} subjects={subjects.map(option)} tools={tools.map(option)} />
}
