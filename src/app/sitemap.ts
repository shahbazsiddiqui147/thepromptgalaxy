import type { MetadataRoute } from 'next'
import { getSiteIndexData, MIN_PROMPTS_FOR_COMBO_PAGE } from '@/lib/queries'
import { buildSitemap } from '@/lib/siteIndex'

export const dynamic = 'force-dynamic'

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  return buildSitemap(await getSiteIndexData(), MIN_PROMPTS_FOR_COMBO_PAGE)
}
