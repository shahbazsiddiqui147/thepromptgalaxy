import type { Metadata } from 'next'
import { fontVariables } from './fonts'
import { ImageRetry } from '@/components/ImageRetry'
import { ConsentBar } from '@/components/site/ConsentBar'
import { TrackClicks } from '@/components/site/TrackClicks'
import { analyticsConfig, FLOWETRA_ORIGIN, gtmSnippet } from '@/lib/analytics/config'
import { getSiteSettings } from '@/lib/queries'
import { socialDefaults } from '@/lib/seo'
import './globals.css'

// Every page under (site) reads the CMS (site settings, library stats) and the Docker build has no
// database, so nothing here is prerendered at build time: pages render per request instead.
export const dynamic = 'force-dynamic'

export async function generateMetadata(): Promise<Metadata> {
  const faviconUrl = (await getSiteSettings()).favicon?.url

  return {
    title: {
      default: 'The Prompt Galaxy',
      template: '%s — The Prompt Galaxy',
    },
    description: 'Every look, every tool, charted in one place.',
    icons: faviconUrl ? { icon: faviconUrl } : undefined,
    // For pages that set no card of their own.
    ...socialDefaults(),
  }
}

// Analytics is added here only. The admin and dashboard have their own root layouts.
export default function SiteLayout({ children }: { children: React.ReactNode }) {
  const { flowetraKey, gtmId } = analyticsConfig()

  return (
    <html lang="en" className={fontVariables}>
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
