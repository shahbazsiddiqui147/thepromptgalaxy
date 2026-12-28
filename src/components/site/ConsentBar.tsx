'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { applyConsent, SETTINGS_EVENT, storedConsent, type Consent } from '@/lib/analytics/consent'

// Shown until the visitor chooses, and again from "Cookie settings" in the footer.
export function ConsentBar() {
  // Closed on the server: only the browser knows whether a choice was already made.
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (!storedConsent()) setOpen(true)
    const reopen = () => setOpen(true)
    window.addEventListener(SETTINGS_EVENT, reopen)
    return () => window.removeEventListener(SETTINGS_EVENT, reopen)
  }, [])

  if (!open) return null

  const choose = (choice: Consent) => {
    applyConsent(choice)
    setOpen(false)
  }

  return (
    <div className="consent-bar" role="region" aria-label="Cookie consent">
      <p>
        May we use Google cookies for analytics and advertising measurement? <Link href="/privacy/#cookies">Privacy policy</Link>
      </p>
      <div className="consent-actions">
        <button type="button" className="btn btn-secondary" data-consent="denied" onClick={() => choose('denied')}>
          Decline
        </button>
        <button type="button" className="btn btn-primary" data-consent="granted" onClick={() => choose('granted')}>
          Accept
        </button>
      </div>
    </div>
  )
}
