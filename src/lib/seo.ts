// Titles, descriptions, robots rules and structured data for the public pages. Pure functions.

import type { Metadata } from 'next'
import { SITE_URL } from './siteIndex'

const SITE_NAME = 'The Prompt Galaxy'
const TITLE_SUFFIX = ` — ${SITE_NAME}`
// What search results show without cutting off.
const TITLE_MIN = 45
const TITLE_MAX = 60
const DESCRIPTION_MIN = 130
const DESCRIPTION_MAX = 155

/** Adds the site name only while the whole title still fits. */
export function pageTitle(title: string): { absolute: string } {
  const full = title + TITLE_SUFFIX
  return { absolute: full.length <= TITLE_MAX ? full : title }
}

/** The first wording that fits, preferring the ones that keep the site name. */
function fitTitle(...wordings: string[]): { absolute: string } {
  const options = [...wordings.map((wording) => wording + TITLE_SUFFIX), ...wordings]
  const fit = options.find((option) => option.length >= TITLE_MIN && option.length <= TITLE_MAX)
  return fit ? { absolute: fit } : pageTitle(wordings[0])
}

/** Shortens at the end of a sentence or clause where there is one, else at a word. */
export function clampDescription(text: string): string {
  const value = text.replace(/\s+/g, ' ').trim()
  if (value.length <= DESCRIPTION_MAX) return value

  const end = [...value.slice(0, DESCRIPTION_MAX + 1).matchAll(/[.!?,;:](?=\s)|\s—/g)]
    .filter((match) => match.index >= 90 && match.index < DESCRIPTION_MAX)
    .pop()
  if (end) return value.slice(0, end.index).trim() + (/[.!?]/.test(end[0]) ? end[0] : '.')

  const words = value.slice(0, DESCRIPTION_MAX)
  return `${words.slice(0, words.lastIndexOf(' ')).replace(/[\s,;:—-]+$/, '')}…`
}

function fitDescription(...wordings: string[]): string {
  return wordings.find((wording) => wording.length >= DESCRIPTION_MIN && wording.length <= DESCRIPTION_MAX) ?? clampDescription(wordings[0])
}

export function categoryMeta(name: string, written: string | null | undefined) {
  const own = written?.replace(/\s+/g, ' ').trim()
  const description = own
    ? fitDescription(
        own,
        ...[
          'Copy any prompt free and compare it with its example output before you try it.',
          'Copy any prompt free and see its example output first.',
          'Copy any prompt free and see its example output.',
          'Every prompt is free to copy.',
          'Free to copy.',
        ].map((tail) => `${own} ${tail}`),
      )
    : fitDescription(
        `${name} AI image prompts to copy free. Paste one into ChatGPT or another image tool and see the example output each prompt is published with.`,
        `${name} AI image prompts to copy free. Paste one into your image tool and see the example output each prompt is published with.`,
        `${name} AI image prompts, free to copy, each published with an example output so you can see the look before you try it yourself.`,
        `${name} AI image prompts from The Prompt Galaxy, free to copy, each published with an example output so you can see the look before you try it.`,
      )
  return { title: fitTitle(`${name} AI Image Prompts to Copy`, `${name} AI Image Prompts`), description }
}

export function toolMeta(name: string) {
  return {
    title: fitTitle(`AI Image Prompts for ${name}`, `${name} AI Image Prompts to Copy`),
    description: fitDescription(
      `Copy free AI image prompts for ${name}. Each published prompt shows an example output, so you know the look you are aiming for before you paste it in.`,
      `Free AI image prompts for ${name}. Each published prompt shows an example output, so you know the look you want before you paste it in.`,
      `AI image prompts for ${name}, free to copy. Each published prompt shows an example output, so you can judge the look before you try it.`,
      `AI image prompts for ${name} from The Prompt Galaxy. Each published prompt is free to copy and shows an example output of the look.`,
    ),
  }
}

/** Pages whose wording does not depend on the library. */
export const STATIC_PAGES = {
  '/': {
    title: { absolute: 'The Prompt Galaxy: Tested AI Image Prompts to Copy' },
    description:
      'Copy tested AI image prompts for portraits, retro, fashion and seasonal photos. Each shows a real example output, so you see the look before you try it.',
  },
  '/tool/': {
    title: pageTitle('AI Image Prompts by Tool and Model'),
    description:
      'Pick the AI image tool you already use and see the prompts tagged to work with it. Each prompt is free to copy and comes with an example output image.',
  },
  '/style/': {
    title: pageTitle('AI Photo Prompts by Art Style'),
    description:
      'Browse AI photo prompts by art style, from studio headshots to retro flash. Open a style to see every prompt with that look and its example output.',
  },
  '/about/': {
    title: pageTitle('About Our Tested AI Prompt Library'),
    description:
      'The Prompt Galaxy is a library of AI image prompts tested before publishing. Each one comes with an example output and is free to copy. Submit your own.',
  },
  '/contact/': {
    title: pageTitle('Contact Us: Prompts and Submissions'),
    description:
      'Questions about a prompt or a submission? Send The Prompt Galaxy a message with the contact form. We read what arrives, but cannot promise a reply.',
  },
  '/browse/': {
    title: pageTitle('Browse All AI Image Prompts'),
    description:
      'Browse the newest AI image prompts in one place and filter them by category or tool. Every prompt is free to copy and shows an example output image.',
  },
  '/search/': {
    title: pageTitle('Search the AI Image Prompt Library'),
    description:
      'Search The Prompt Galaxy by keyword to find AI image prompts for a look, subject or tool. Results are free to copy and each shows an example output.',
  },
  '/premium/': {
    title: pageTitle('Premium Plans (Not Open Yet)'),
    description:
      'Premium is not open yet and there is nothing to buy. Every published prompt on The Prompt Galaxy is free to copy, with no subscription needed today.',
  },
  '/chains/': {
    title: pageTitle('Multi-Step AI Prompt Chains'),
    description:
      'Multi-step AI prompt chains: run each step in order in the same conversation, so every step carries context forward from the one before it.',
  },
  '/guides/': {
    title: pageTitle('Guides to AI Photo Prompts'),
    description:
      'Practical guides to AI photo prompts: how to keep your own face, get a professional headshot and recreate film looks, with prompts you can copy free.',
  },
  '/privacy/': {
    title: pageTitle('Privacy Policy: Your Data and Cookies'),
    description:
      'How The Prompt Galaxy collects, uses and stores account and submission data, which cookies and analytics run on the site, and the choices you have.',
  },
  '/submit/': {
    title: pageTitle('Submit Your AI Image Prompt'),
    description:
      'Share an AI image prompt you have tested, with an example of what it made. We choose what to publish, and not every submission will appear here.',
  },
}

export function styleMeta(name: string) {
  return {
    title: fitTitle(`${name} AI Photo Prompts`, `${name} AI Photo Prompts to Copy`),
    description: fitDescription(
      `Browse ${name} AI photo prompts, free to copy. Each published prompt shows an example output, so you can judge the look before you paste it in.`,
      `${name} AI photo prompts, free to copy. Each published prompt shows an example output, so you can judge the look before you paste it in.`,
      `${name} AI photo prompts, free to copy. Each published one shows an example output so you can judge the look before you try it.`,
      `Browse ${name} AI photo prompts from The Prompt Galaxy, free to copy. Each published prompt shows an example output, so you can judge the look.`,
    ),
  }
}

export function guideMeta(guide: { title: string; summary: string; seoTitle: string | null; seoDescription: string | null }) {
  return { title: pageTitle(guide.seoTitle || guide.title), description: clampDescription(guide.seoDescription || guide.summary) }
}

export function comboMeta(style: string, subject: string) {
  return {
    title: comboTitle(style, subject),
    description: fitDescription(
      `${subject} AI prompts in the ${style} style, free to copy. Each one shows an example output, so you can see the look before you try it yourself.`,
      `${subject} prompts in the ${style} style, free to copy. Each one shows an example output, so you can see the look before you try it.`,
      `${subject} prompts in the ${style} style, free to copy. Each one shows an example output, so you can judge the look first.`,
      `${subject} prompts in the ${style} style, free to copy, each with an example output of the look.`,
      `${subject} AI image prompts in the ${style} style, free to copy. Each one shows an example output, so you can see the look before you try it yourself.`,
    ),
  }
}

export function comboTitle(style: string, subject: string): { absolute: string } {
  const words = (value: string) => value.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean)
  // "Cinematic Portrait" + "Portrait Photography" would say Portrait twice in a row.
  const overlap = words(style).some((word) => words(subject).includes(word))
  return pageTitle(overlap ? `${style} Prompts for ${subject}` : `${style} ${subject} Prompts`)
}

export const FILTER_PARAMS = ['style', 'tool', 'subject', 'sort']

/** A filtered or sorted view repeats the clean page, so it stays out of the index. */
export function filterRobots(query: Record<string, unknown>): Metadata['robots'] {
  return FILTER_PARAMS.some((key) => query[key] !== undefined) ? { index: false, follow: true } : undefined
}

/** For category, style and tool pages: one with nothing published yet is not worth indexing. */
export function hubRobots(publishedCount: number, query: Record<string, unknown>): Metadata['robots'] {
  return publishedCount === 0 ? { index: false, follow: true } : filterRobots(query)
}

export function relFor(href: string): 'nofollow' | undefined {
  return new RegExp(`[?&](${FILTER_PARAMS.join('|')})=`).test(href) ? 'nofollow' : undefined
}

export type SocialImage = { url: string; width?: number; height?: number; alt: string }

/** The card shown when a shared page has no picture of its own. */
export const DEFAULT_SOCIAL_IMAGE: SocialImage = { url: `${SITE_URL}/og-default.png`, width: 1200, height: 630, alt: 'The Prompt Galaxy: tested AI image prompts to copy' }

/** What every card says, whatever the page. Title and description are taken from the page's own. */
export function socialDefaults(image: SocialImage = DEFAULT_SOCIAL_IMAGE, type: 'website' | 'article' = 'website') {
  return {
    openGraph: { type, siteName: SITE_NAME, images: [image] },
    twitter: { card: 'summary_large_image' as const, images: [image] },
  }
}

/** A page's canonical, og:url and social card together, so they cannot disagree. */
export function pageAddress(path: string, image?: SocialImage, type?: 'website' | 'article') {
  const url = `${SITE_URL}${path}`
  const social = socialDefaults(image, type)
  return { alternates: { canonical: url }, openGraph: { ...social.openGraph, url }, twitter: social.twitter } satisfies Metadata
}

const ORGANIZATION_ID = `${SITE_URL}/#organization`
const WEBSITE_ID = `${SITE_URL}/#website`

export function siteSchema(): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'Organization', '@id': ORGANIZATION_ID, name: SITE_NAME, url: `${SITE_URL}/` },
      { '@type': 'WebSite', '@id': WEBSITE_ID, name: SITE_NAME, url: `${SITE_URL}/`, publisher: { '@id': ORGANIZATION_ID } },
    ],
  }
}

/** For the fixed pages: says what kind of page this is, in the words of its title and description. */
export function pageSchema(type: 'AboutPage' | 'ContactPage' | 'WebPage', path: keyof typeof STATIC_PAGES): Record<string, unknown> {
  const url = `${SITE_URL}${path}`
  const { title, description } = STATIC_PAGES[path]
  return { '@context': 'https://schema.org', '@type': type, '@id': `${url}#page`, url, name: title.absolute, description, isPartOf: { '@id': WEBSITE_ID } }
}

type Named = { name: string; path: string }

export function hubSchema({ path, name, description, crumbs, items }: { path: string; name: string; description: string; crumbs: Named[]; items: Named[] }): Record<string, unknown> {
  const url = `${SITE_URL}${path}`
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'CollectionPage',
        '@id': `${url}#page`,
        url,
        name,
        description,
        isPartOf: { '@id': WEBSITE_ID },
        mainEntity: items.length
          ? { '@type': 'ItemList', itemListElement: items.map((item, index) => ({ '@type': 'ListItem', position: index + 1, name: item.name, url: `${SITE_URL}${item.path}` })) }
          : undefined,
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [{ name: 'Home', path: '/' }, ...crumbs].map((crumb, index) => ({ '@type': 'ListItem', position: index + 1, name: crumb.name, item: `${SITE_URL}${crumb.path}` })),
      },
    ],
  }
}

type Person = { name: string; slug: string }

const person = ({ name, slug }: Person) => ({ '@type': 'Person', name, url: `${SITE_URL}/authors/${slug}/` })

export function articleSchema(article: {
  path: string
  title: string
  description: string
  image: string | null
  publishedAt: string | null
  updatedAt: string
  author: Person | null
}): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: article.title,
    description: article.description,
    mainEntityOfPage: `${SITE_URL}${article.path}`,
    image: article.image ? [article.image] : undefined,
    datePublished: article.publishedAt ?? undefined,
    dateModified: article.updatedAt,
    author: article.author ? person(article.author) : undefined,
    publisher: { '@id': ORGANIZATION_ID },
  }
}

export function profileSchema(author: Person & { bio: string; image: string | null }): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'ProfilePage',
    mainEntity: { ...person(author), description: author.bio || undefined, image: author.image ?? undefined },
  }
}
