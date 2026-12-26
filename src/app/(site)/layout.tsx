import type { Metadata } from 'next'
import { archivo } from './fonts'
import { ImageRetry } from '@/components/ImageRetry'
import { getSiteSettings } from '@/lib/queries'
import type { Media } from '@/payload-types'
import './globals.css'

// Every page under (site) reads the CMS (site settings, library stats) and the Docker build has no
// database, so nothing here is prerendered at build time: pages render per request instead.
export const dynamic = 'force-dynamic'

export async function generateMetadata(): Promise<Metadata> {
  const siteSettings = await getSiteSettings()
  const favicon = typeof siteSettings.favicon === 'object' ? (siteSettings.favicon as Media | null) : null
  const faviconUrl = favicon?.url

  return {
    title: {
      default: 'The Prompt Galaxy',
      template: '%s — The Prompt Galaxy',
    },
    description: 'Every look, every tool, charted in one place.',
    icons: faviconUrl ? { icon: faviconUrl } : undefined,
  }
}

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={archivo.variable}>
      <body>
        {children}
        <ImageRetry />
      </body>
    </html>
  )
}
