import type { MetadataRoute } from 'next'
import { FILTER_PARAMS } from '../lib/seo'
import { SITE_URL } from '../lib/siteIndex'

// Written on each request: SITE_NOINDEX is set on the running copy, not while the image is built.
export const dynamic = 'force-dynamic'

export default function robots(): MetadataRoute.Robots {
  // A rehearsal copy of the site: nothing on it is to be crawled.
  if (process.env.SITE_NOINDEX === 'true') return { rules: { userAgent: '*', disallow: '/' } }
  return {
    rules: {
      userAgent: '*',
      // Uploaded images are served from /api/media/file/, so that path stays crawlable.
      allow: ['/', '/api/media/file/'],
      disallow: [
        '/admin/', '/dashboard/', '/api/', '/p/', '/account/', '/login/', '/register/', '/signup/',
        // Filtered and sorted views repeat the clean page, so crawlers need not fetch them.
        ...FILTER_PARAMS.flatMap((param) => [`/*?${param}=`, `/*&${param}=`]),
      ],
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
  }
}
