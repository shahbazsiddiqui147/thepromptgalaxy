'use client'

import { SETTINGS_EVENT } from '@/lib/analytics/consent'

export function CookieSettingsButton() {
  return (
    <button type="button" className="cookie-settings" onClick={() => window.dispatchEvent(new Event(SETTINGS_EVENT))}>
      Cookie settings
    </button>
  )
}
