import { STATIC_PAGES, hubRobots } from '@/lib/seo'
import type { Metadata } from 'next'
import { getChainPrompts } from '@/lib/queries'
import { ArchiveListing } from '@/components/ArchiveListing'

export const dynamic = 'force-dynamic'

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}): Promise<Metadata> {
  return {
    ...STATIC_PAGES['/chains/'],
    robots: hubRobots((await getChainPrompts()).length, await searchParams),
    alternates: { canonical: 'https://thepromptgalaxy.com/chains/' },
  }
}

export default async function ChainsPage() {
  const prompts = await getChainPrompts()

  return (
    <ArchiveListing
      title="Prompt Chains"
      intro="Multi-step prompt sequences — each step carries context forward from the last, run in order in the same conversation."
      prompts={prompts}
      crumbs={[
        { label: 'Home', href: '/' },
        { label: 'Chains', href: '/chains/' },
      ]}
      canonicalUrl="https://thepromptgalaxy.com/chains/"
    />
  )
}
