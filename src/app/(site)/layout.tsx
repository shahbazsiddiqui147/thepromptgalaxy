import type { Metadata } from 'next'
import { archivo } from './fonts'
import { ImageRetry } from '@/components/ImageRetry'
import { ConsentBar } from '@/components/site/ConsentBar'
import { TrackClicks } from '@/components/site/TrackClicks'
import { analyticsConfig, FLOWETRA_ORIGIN, gtmSnippet } from '@/lib/analytics/config'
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

// Analytics is added here only. The admin and dashboard have their own root layouts.
export default function SiteLayout({ children }: { children: React.ReactNode }) {
  const { flowetraKey, gtmId } = analyticsConfig()

  return (
    <html lang="en" className={archivo.variable}>
      {gtmId && (
        <head>
          <script id="gtm" dangerouslySetInnerHTML={{ __html: gtmSnippet(gtmId) }} />
        </head>
      )}
      <body>
        {gtmId && (
          <noscript>
            <iframe src={`https://www.googletagmanager.com/ns.html?id=${gtmId}`} height="0" width="0" style={{ display: 'none', visibility: 'hidden' }} title="Google Tag Manager" />
          </noscript>
        )}
        {children}
        <ImageRetry />
        {gtmId && <ConsentBar />}
        {flowetraKey && (
          <>
            <script defer src={`${FLOWETRA_ORIGIN}/t.js`} data-site={flowetraKey} />
            <TrackClicks />
          </>
        )}
      </body>
    </html>
  )
}
