// Which analytics the public site loads. Both are off unless their variable is set.
//
// The variables are looked up by a computed name on purpose: Next.js writes a literal
// `process.env.NEXT_PUBLIC_X` into the build, and the Docker build has none of these, so they
// would stay empty forever. Read this way they come from the running container, like every
// other value this site uses.

import { CONSENT_KEY, consentSettings } from './consent'

type Env = Record<string, string | undefined>

const FLOWETRA_KEY = 'NEXT_PUBLIC_FLOWETRA_SITE_KEY'
const GTM_ID = 'NEXT_PUBLIC_GTM_ID'

export const FLOWETRA_ORIGIN = 'https://flowetra.com'

// Both values end up inside the page, so anything that is not the expected shape is ignored.
const match = (value: string | undefined, shape: RegExp) => {
  const trimmed = value?.trim()
  return trimmed && shape.test(trimmed) ? trimmed : null
}

export function analyticsConfig(env: Env = process.env) {
  return {
    flowetraKey: match(env[FLOWETRA_KEY], /^[A-Za-z0-9_-]{8,64}$/),
    gtmId: match(env[GTM_ID], /^GTM-[A-Z0-9]{4,12}$/),
  }
}

/**
 * Google's standard container snippet, with Consent Mode v2 set before it: everything is denied
 * until the visitor accepts. `id` must come from analyticsConfig, which checks its shape.
 */
export function gtmSnippet(id: string): string {
  return `window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}
gtag('consent','default',${JSON.stringify(consentSettings('denied'))});
try{if(localStorage.getItem('${CONSENT_KEY}')==='granted')gtag('consent','update',${JSON.stringify(consentSettings('granted'))});}catch(e){}
(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':
new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],
j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src=
'https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);
})(window,document,'script','dataLayer','${id}');`
}
