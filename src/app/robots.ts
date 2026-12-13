import type { MetadataRoute } from 'next'
import { SITE_URL } from '@/lib/siteIndex'

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      // Uploaded images are served from /api/media/file/, so that path stays crawlable.
      allow: ['/', '/api/media/file/'],
      disallow: ['/admin/', '/dashboard/', '/api/', '/p/', '/account/', '/login/', '/register/', '/signup/'],
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
  }
}
