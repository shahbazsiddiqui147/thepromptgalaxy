/** Article HTML as the editor or an import sends it, cut down to safe formatting. */
import sanitizeHtml from 'sanitize-html'

/** A link to a page of this site, with the trailing slash every page address has; null for any other. */
function ownAddress(href: string | undefined): string | null {
  if (!href) return null
  const match = href.match(/^(https:\/\/thepromptgalaxy\.com(?=[/?#]|$)|(?=\/(?![/\\])))([^?#]*)(.*)$/)
  if (!match) return null
  const [, origin, path, rest] = match
  const needsSlash = !path.endsWith('/') && !/\.[a-z0-9]+$/i.test(path)
  return `${origin}${path}${needsSlash ? '/' : ''}${rest}`
}

export function sanitizeRichText(html: string): string {
  const clean = sanitizeHtml(html, {
    allowedTags: ['p', 'br', 'strong', 'em', 'u', 's', 'h2', 'h3', 'h4', 'ul', 'ol', 'li', 'blockquote', 'a', 'code', 'pre', 'hr'],
    allowedAttributes: { a: ['href', 'title', 'target', 'rel'] },
    allowedSchemes: ['http', 'https', 'mailto'],
    allowProtocolRelative: false,
    transformTags: {
      b: 'strong',
      i: 'em',
      strike: 's',
      // The browser's editor makes divs for new lines; the page's only H1 is its title.
      div: 'p',
      h1: 'h2',
      a: (tagName, attribs) => {
        const own = ownAddress(attribs.href)
        // Links within the site are followed; ones leading away are not.
        if (own) {
          const { rel: _rel, target: _target, ...kept } = attribs
          return { tagName, attribs: { ...kept, href: own } }
        }
        return { tagName, attribs: { ...attribs, rel: 'noopener noreferrer nofollow', ...(attribs.target ? { target: '_blank' } : {}) } }
      },
    },
  }).trim()
  const hasContent = clean.includes('<hr') || clean.replace(/<[^>]*>|&nbsp;|\s/g, '') !== ''
  return hasContent ? clean : ''
}
