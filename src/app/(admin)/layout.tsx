import type { Metadata } from 'next'
import { fontVariables } from '../(site)/fonts'
import '../(site)/modernist.css'
import './admin.css'

// The admin signs people in against the database, so none of it can be prerendered at build time.
export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: {
    default: 'Admin',
    template: '%s — Prompt Galaxy',
  },
  robots: { index: false, follow: false },
}

export default function AdminRootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={fontVariables}>
      <body className="dash-body">{children}</body>
    </html>
  )
}
