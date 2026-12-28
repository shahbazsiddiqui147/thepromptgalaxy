// The visitor's choice about Google's cookies, passed to Google as Consent Mode v2.
// Flowetra sets no cookies and is not affected by it. The choice itself is kept in
// localStorage, so declining does not set a cookie either.

export const CONSENT_KEY = 'tpg-consent'
export const SETTINGS_EVENT = 'tpg:cookie-settings'

export type Consent = 'granted' | 'denied'

export const consentSettings = (state: Consent) => ({
  ad_storage: state,
  analytics_storage: state,
  ad_user_data: state,
  ad_personalization: state,
})

type Host = {
  localStorage: { getItem: (key: string) => string | null; setItem: (key: string, value: string) => void }
  document: { cookie: string }
  location: { hostname: string }
  gtag?: (...args: unknown[]) => void
}

export function storedConsent(host: Host = window as unknown as Host): Consent | null {
  try {
    const value = host.localStorage.getItem(CONSENT_KEY)
    return value === 'granted' || value === 'denied' ? value : null
  } catch {
    return null
  }
}

export function applyConsent(choice: Consent, host: Host = window as unknown as Host): void {
  try {
    host.localStorage.setItem(CONSENT_KEY, choice)
  } catch {
    // Private windows can refuse storage. The choice then lasts for this page only.
  }
  // gtag is declared by the snippet in <head>.
  host.gtag?.('consent', 'update', consentSettings(choice))
  if (choice === 'denied') clearGoogleCookies(host.document, host.location.hostname)
}

/** Removes cookies Google set after an earlier Accept, so declining takes effect on them too. */
export function clearGoogleCookies(document: { cookie: string }, hostname: string): void {
  const names = document.cookie
    .split(';')
    .map((pair) => pair.split('=')[0].trim())
    .filter((name) => /^_(ga|gcl)/.test(name))
  // Google Analytics writes to the registrable domain, which covers www too.
  const domains = ['', hostname, `.${hostname}`, `.${hostname.split('.').slice(-2).join('.')}`]
  for (const name of names) {
    for (const domain of domains) {
      document.cookie = `${name}=; Max-Age=0; path=/${domain ? `; domain=${domain}` : ''}`
    }
  }
}
