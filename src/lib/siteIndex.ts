// Builds the content of /sitemap.xml and /llms.txt. Pure functions, no database access:
// the data comes from getSiteIndexData() in ./queries.

export const SITE_URL = 'https://thepromptgalaxy.com'

const MAX_LLMS_PROMPTS = 200

export type IndexedTaxonomy = { name: string; slug: string; description?: string | null; updatedAt: string }

export type IndexedPrompt = {
  title: string
  slug: string
  summary: string
  subjectSlug: string
  styleSlug: string
  toolSlugs: string[]
  isChain: boolean
  updatedAt: string
}

export type IndexedGuide = { title: string; slug: string; summary: string; updatedAt: string; authorSlug: string }

export type SiteIndexData = {
  /** Published guides only, newest first. */
  guides?: IndexedGuide[]
  subjects: IndexedTaxonomy[]
  tools: IndexedTaxonomy[]
  styles: IndexedTaxonomy[]
  /** Published prompts only, newest first. */
  prompts: IndexedPrompt[]
}

export type SitemapEntry = { url: string; lastModified?: string }

// Indexable pages that exist regardless of content. /browse/, /search/ and /premium/ are noindex.
const STATIC_PATHS = ['/', '/tool/', '/style/', '/about/', '/contact/', '/privacy/', '/submit/']

export function promptPath(prompt: Pick<IndexedPrompt, 'subjectSlug' | 'styleSlug' | 'slug'>): string {
  return `/${prompt.subjectSlug}/${prompt.styleSlug}/${prompt.slug}/`
}

export function buildSitemap(data: SiteIndexData, minPromptsForCombo: number): SitemapEntry[] {
  // Subject + style pages only exist once they have enough prompts (they 404 below the threshold).
  const combos = new Map<string, number>()
  for (const prompt of data.prompts) {
    const path = `/${prompt.subjectSlug}/${prompt.styleSlug}/`
    combos.set(path, (combos.get(path) ?? 0) + 1)
  }

  const entry = (path: string, lastModified?: string): SitemapEntry => ({ url: `${SITE_URL}${path}`, lastModified })

  const chains = data.prompts.some((prompt) => prompt.isChain)

  // A category, tool or style with nothing published is noindex, so it is not listed either.
  const subjects = new Set(data.prompts.map((prompt) => prompt.subjectSlug))
  const tools = new Set(data.prompts.flatMap((prompt) => prompt.toolSlugs))
  const styles = new Set(data.prompts.map((prompt) => prompt.styleSlug))

  const guides = data.guides ?? []
  const authors = new Set(guides.map((guide) => guide.authorSlug))

  return [
    ...STATIC_PATHS.map((path) => entry(path)),
    // Nothing to read at /guides/ until the first one is published.
    ...(guides.length ? [entry('/guides/')] : []),
    ...guides.map((guide) => entry(`/guides/${guide.slug}/`, guide.updatedAt)),
    ...[...authors].map((slug) => entry(`/authors/${slug}/`)),
    ...(chains ? [entry('/chains/')] : []),
    ...data.subjects.filter((subject) => subjects.has(subject.slug)).map((subject) => entry(`/${subject.slug}/`, subject.updatedAt)),
    ...data.tools.filter((tool) => tools.has(tool.slug)).map((tool) => entry(`/tool/${tool.slug}/`, tool.updatedAt)),
    ...data.styles.filter((style) => styles.has(style.slug)).map((style) => entry(`/style/${style.slug}/`, style.updatedAt)),
    ...[...combos].filter(([, count]) => count >= minPromptsForCombo).map(([path]) => entry(path)),
    ...data.prompts.map((prompt) => entry(promptPath(prompt), prompt.updatedAt)),
  ]
}

// Keeps each list item on one line and stops titles from breaking the Markdown link syntax.
function oneLine(value: string): string {
  return value.replace(/\s+/g, ' ').trim()
}

function linkText(value: string): string {
  return oneLine(value).replace(/[[\]]/g, '')
}

function plural(count: number, word: string, many = `${word}s`): string {
  return `${count} ${count === 1 ? word : many}`
}

function section(heading: string, lines: string[]): string[] {
  return lines.length > 0 ? [`## ${heading}`, ...lines, ''] : []
}

/** A plain-text overview of the site for AI crawlers and answer engines (llmstxt.org). */
export function buildLlmsText(data: SiteIndexData): string {
  const taxonomy = (items: IndexedTaxonomy[], prefix: string) =>
    items.map((item) => {
      const description = item.description ? `: ${oneLine(item.description)}` : ''
      return `- [${linkText(item.name)}](${SITE_URL}${prefix}${item.slug}/)${description}`
    })

  const prompts = data.prompts.slice(0, MAX_LLMS_PROMPTS).map((prompt) => {
    const summary = prompt.summary ? `: ${oneLine(prompt.summary)}` : ''
    return `- [${linkText(prompt.title)}](${SITE_URL}${promptPath(prompt)})${summary}`
  })

  const guides = (data.guides ?? []).map((guide) => {
    const summary = guide.summary ? `: ${oneLine(guide.summary)}` : ''
    return `- [${linkText(guide.title)}](${SITE_URL}/guides/${guide.slug}/)${summary}`
  })

  return [
    '# The Prompt Galaxy',
    '',
    `> A library of tested AI image prompts: ${plural(data.prompts.length, 'published prompt')} across ${plural(data.tools.length, 'tool')} and ${plural(data.subjects.length, 'category', 'categories')}.`,
    '',
    ...section('Guides', guides),
    ...section('Categories', taxonomy(data.subjects, '/')),
    ...section('Tools', taxonomy(data.tools, '/tool/')),
    ...section('Art styles', taxonomy(data.styles, '/style/')),
    ...section('Prompts', prompts),
    `Full list of pages: ${SITE_URL}/sitemap.xml`,
    '',
  ].join('\n')
}
