import type { MetadataRoute } from 'next'
import { FILTER_PARAMS } from '../lib/seo'
import { SITE_URL } from '../lib/siteIndex'

export default function robots(): MetadataRoute.Robots {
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
