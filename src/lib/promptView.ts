import type { PromptRecord } from '@/lib/content/types'

const TONES = [300, 400, 500, 600, 700, 800] as const

export type PromptTone = (typeof TONES)[number]

export type PromptCardData = {
  id: number
  title: string
  href: string
  eyebrow: string
  saves: number
  chain: boolean
  stepCount: number
  tone: PromptTone
  imageUrl: string | null
  imageAlt: string
  copyText: string
  subjectId: number
  subjectSlug: string
  subjectName: string
  styleId: number
  styleSlug: string
  styleName: string
  toolIds: number[]
  greatToolIds: number[]
  createdAt: string
}

export function promptCopyText(prompt: PromptRecord): string {
  if (prompt.usesSteps) {
    return prompt.steps
      .map((step) => step.promptText)
      .filter((text) => text.trim())
      .join('\n\n')
  }
  return prompt.promptText?.trim() ?? ''
}

/** The picture that shows what a prompt makes: its example output, or its cover. */
export function exampleMedia(prompt: PromptRecord) {
  const example = prompt.usesSteps ? prompt.steps[0]?.image : prompt.examples[0]?.image
  return (example?.url ? example : prompt.cover) ?? null
}

export function toPromptCard(prompt: PromptRecord, saveCount = 0, eyebrow: 'subject' | 'style' = 'style'): PromptCardData {
  const { category, style, cover } = prompt
  return {
    id: prompt.id,
    title: prompt.title,
    href: `/${category.slug}/${style.slug}/${prompt.slug}/`,
    eyebrow: eyebrow === 'subject' ? category.name : style.name,
    saves: saveCount,
    chain: prompt.usesSteps,
    stepCount: prompt.steps.length,
    tone: TONES[Math.abs(prompt.id) % TONES.length],
    imageUrl: cover ? (cover.card?.url ?? cover.url) : null,
    imageAlt: cover?.alt || prompt.title,
    copyText: promptCopyText(prompt),
    subjectId: category.id,
    subjectSlug: category.slug,
    subjectName: category.name,
    styleId: style.id,
    styleSlug: style.slug,
    styleName: style.name,
    toolIds: prompt.tools.map((tool) => tool.id),
    greatToolIds: prompt.tools.filter((tool) => tool.fit === 'great').map((tool) => tool.id),
    createdAt: prompt.createdAt,
  }
}

export function formatSaves(count: number): string {
  if (count >= 1000) {
    const value = count / 1000
    const digits = count >= 10000 ? 0 : 1
    return `${value.toFixed(digits).replace(/\.0$/, '')}k`
  }
  return String(count)
}

export function sortPromptCards(cards: PromptCardData[], sort: 'saved' | 'new'): PromptCardData[] {
  const next = [...cards]
  if (sort === 'new') {
    next.sort((a, b) => b.createdAt.localeCompare(a.createdAt) || a.title.localeCompare(b.title))
  } else {
    next.sort((a, b) => b.saves - a.saves || a.title.localeCompare(b.title))
  }
  return next
}
