import type { Metadata } from 'next'
import { archivo } from '../(site)/fonts'
import '../(site)/globals.css'

// The admin's draft preview: the site's styles, without its analytics or indexing.
export const dynamic = 'force-dynamic'

export const metadata: Metadata = { title: 'Preview', robots: { index: false, follow: false } }

export default function PreviewLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={archivo.variable}>
      <body>{children}</body>
    </html>
  )
}
