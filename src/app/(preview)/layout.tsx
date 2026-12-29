import type { Metadata } from 'next'
import { fontVariables } from '../(site)/fonts'
import '../(site)/globals.css'

// The admin's draft preview: the site's styles, without its analytics or indexing.
export const dynamic = 'force-dynamic'

export const metadata: Metadata = { title: 'Preview', robots: { index: false, follow: false } }

export default function PreviewLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={fontVariables}>
      <body>{children}</body>
    </html>
  )
}
