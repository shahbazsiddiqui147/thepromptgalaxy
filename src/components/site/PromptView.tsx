import Image from 'next/image'
import Link from 'next/link'
import { AdSlot } from '@/components/AdSlot'
import { FaqAccordion } from '@/components/FaqAccordion'
import { PromptCard } from '@/components/PromptCard'
import { QuickAnswer } from '@/components/QuickAnswer'
import { SaveButton } from '@/components/SaveButton'
import { GuideStrip } from '@/components/site/GuideStrip'
import { CopyTextButton } from '@/components/site/CopyTextButton'
import { ExampleWithReference, type PanelImage } from '@/components/site/ExampleWithReference'
import { toolPickEvent } from '@/lib/analytics/events'
import { guidesForPrompt } from '@/lib/guides'
import type { MediaRecord, PromptRecord } from '@/lib/content/types'
import { exampleMedia, promptCopyText, toPromptCard } from '@/lib/promptView'
import { getAdSettings, getPromptsByIds, getPromptsBySubject, getSavedCount } from '@/lib/queries'
import { relFor } from '@/lib/seo'

function imageOf(media: MediaRecord | null | undefined, title: string): PanelImage | null {
  if (!media) return null
  const url = media.card?.url ?? media.url
  // The frame takes the image’s own shape, so nothing is cropped or letterboxed.
  const sized = media.card ?? media
  return {
    url,
    alt: media.alt || title,
    width: sized.width || 800,
    height: sized.height || 1000,
    thumbUrl: media.thumbnail?.url ?? media.url,
    fullUrl: media.url,
  }
}

/** A prompt's page. The public route and the admin's draft preview both render this. */
export async function PromptView({ prompt, preview = false }: { prompt: PromptRecord; preview?: boolean }) {
  const { category: subject, style: artStyle } = prompt
  const [adSettings, savedCount, siblings, chosen, guides] = await Promise.all([
    getAdSettings(),
    getSavedCount(prompt.id),
    getPromptsBySubject(subject.id),
    getPromptsByIds(prompt.relatedIds),
    guidesForPrompt(prompt.id, artStyle.id),
  ])
  // Ad code never runs inside the admin.
  const adsEnabled = adSettings.enabled && !preview
  const { tools, steps, usesSteps: chain } = prompt
  const primaryTool = tools[0]
  const copyText = promptCopyText(prompt)
  const example = imageOf(exampleMedia(prompt), prompt.title)
  const reference = imageOf(prompt.referenceImage, 'AI-generated sample face reference')

  // Hand-picked prompts in their chosen order, otherwise others from the same category.
  const byId = new Map(chosen.map((item) => [item.id, item]))
  const similar = prompt.relatedIds.flatMap((id) => (id === prompt.id ? [] : (byId.get(id) ?? [])))
  const relatedSource = similar.length > 0 ? similar : siblings.filter((item) => item.id !== prompt.id)
  const related = relatedSource.slice(0, 4).map((item) => toPromptCard(item, 0, 'style'))

  const verifierName = prompt.verifiedByName
  const verifiedOn = prompt.lastVerified
    ? new Date(prompt.lastVerified).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })
    : null

  return (
    <>
      {adsEnabled && adSettings.leaderboardCode?.trim() && (
        <div className="page-pad" style={{ paddingTop: 16 }}>
          <AdSlot html={adSettings.leaderboardCode} />
        </div>
      )}

      <div className="crumb-bar">
        <Link href={`/${subject.slug}/`}>{subject.name}</Link>
        {' / '}
        {primaryTool?.slug ? <Link href={`/tool/${primaryTool.slug}/`}>{primaryTool.name}</Link> : <Link href={`/${subject.slug}/${artStyle.slug}/`}>{artStyle.name}</Link>}
        {' / '}
        {prompt.title}
      </div>

      <div className="detail-split">
        <div className="example-panel">
          {example && reference ? (
            <ExampleWithReference example={example} reference={reference} />
          ) : example ? (
            <figure>
              <Image src={example.url} alt={example.alt} width={example.width} height={example.height} sizes="(max-width: 1100px) 100vw, 50vw" priority />
              <figcaption>Example output</figcaption>
            </figure>
          ) : (
            <div className="example-empty">No example image yet</div>
          )}
        </div>

        <div style={{ padding: 32, display: 'flex', flexDirection: 'column', gap: 20 }}>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {chain && (
              <span className="badge" style={{ background: 'var(--color-text)', color: 'var(--color-bg)' }}>
                CHAIN{steps.length > 0 ? ` · ${steps.length} STEPS` : ''}
              </span>
            )}
            <span className="badge" style={{ background: 'var(--color-bg)', color: 'var(--color-text)', border: '1px solid var(--color-divider)' }}>
              FREE
            </span>
          </div>

          <h1 style={{ fontSize: 36, lineHeight: 1.1, letterSpacing: '-0.02em', margin: 0 }}>{prompt.title}</h1>
          <p style={{ margin: 0, fontSize: 15, color: 'var(--color-neutral-700)' }}>{prompt.blurb}</p>
          {prompt.quickAnswer && <QuickAnswer text={prompt.quickAnswer} />}

          <div style={{ display: 'flex', gap: 16, fontSize: 13, alignItems: 'center', flexWrap: 'wrap' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
              </svg>
              {savedCount.toLocaleString('en-US')} saves
            </span>
            {tools.map((tool) =>
              (
                <Link key={tool.id} href={`/tool/${tool.slug}/`} data-track={toolPickEvent(tool.slug)} className="tag tag-outline" style={{ textDecoration: 'none' }}>
                  {tool.name}
                  {tool.fit === 'great' ? ' · great fit' : ''}
                </Link>
              ),
            )}
            <Link href={`/${subject.slug}/${artStyle.slug}/`} className="tag tag-neutral" style={{ textDecoration: 'none' }}>
              {artStyle.name}
            </Link>
            {prompt.referenceRequired && (
              <span className="tag tag-accent">Reference image{prompt.referenceNote ? ` — ${prompt.referenceNote}` : ''}</span>
            )}
          </div>

          <div style={{ borderTop: '2px solid var(--color-text)', paddingTop: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>
            {chain ? (
              steps.length === 0 ? (
                <p className="empty-state">This chain has no steps yet.</p>
              ) : (
                [<h2 key="heading" style={{ margin: 0, fontFamily: 'var(--font-body)', lineHeight: 1.55, fontSize: 11, letterSpacing: '0.1em', textTransform: 'uppercase', fontWeight: 600, color: 'var(--color-accent-700)' }}>Prompt chain</h2>, ...steps.map((step, index) => (
                  <div key={`${step.label}-${index}`} style={{ background: 'var(--color-surface)', padding: 16, display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <span style={{ fontSize: 11, letterSpacing: '0.1em', textTransform: 'uppercase', fontWeight: 600, color: 'var(--color-accent-700)' }}>
                      Step {index + 1} of {steps.length}
                      {step.label ? ` — ${step.label}` : ''}
                    </span>
                    <p style={{ margin: 0, fontSize: 14, fontFamily: 'ui-monospace, monospace', lineHeight: 1.5 }}>{step.promptText}</p>
                    {step.note && <p style={{ margin: 0, fontSize: 13, color: 'var(--color-neutral-700)' }}>{step.note}</p>}
                  </div>
                ))]
              )
            ) : (
              <div style={{ background: 'var(--color-surface)', padding: 16 }}>
                <h2 style={{ margin: 0, fontFamily: 'var(--font-body)', lineHeight: 1.55, fontSize: 11, letterSpacing: '0.1em', textTransform: 'uppercase', fontWeight: 600, color: 'var(--color-accent-700)' }}>Prompt</h2>
                <p style={{ margin: '8px 0 0', fontSize: 14, fontFamily: 'ui-monospace, monospace', lineHeight: 1.5 }}>
                  {prompt.promptText || 'No prompt text published yet.'}
                </p>
              </div>
            )}
          </div>

          <CopyTextButton text={copyText} label={chain ? 'Copy full chain' : 'Copy prompt'} />
          {!preview && <SaveButton promptId={prompt.id} />}
          {verifiedOn && (
            <p style={{ margin: 0, fontSize: 12, color: 'var(--color-neutral-600)' }}>
              {verifierName ? `Reviewed by ${verifierName} · ` : ''}Last updated {verifiedOn}
            </p>
          )}
          {adsEnabled && adSettings.sidebarCode?.trim() && <AdSlot html={adSettings.sidebarCode} />}
        </div>
      </div>

      {adsEnabled && adSettings.inContentCode?.trim() && (
        <div className="page-pad" style={{ paddingTop: 24 }}>
          <AdSlot html={adSettings.inContentCode} />
        </div>
      )}

      <div className="page-pad" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', paddingTop: 28, paddingBottom: 16, borderTop: '2px solid var(--color-text)' }}>
        <h2 style={{ margin: 0, fontSize: 25 }}>
          More {subject.name} prompts{primaryTool ? ` on ${primaryTool.name}` : ''}
        </h2>
        <Link href={primaryTool?.slug ? `/tool/${primaryTool.slug}/?subject=${subject.slug}` : `/${subject.slug}/`} rel={relFor(primaryTool?.slug ? `/tool/${primaryTool.slug}/?subject=${subject.slug}` : `/${subject.slug}/`)} style={{ fontSize: 14, fontWeight: 600 }}>
          See all →
        </Link>
      </div>
      <div className="card-grid page-pad" style={{ paddingBottom: 40 }}>
        {related.length === 0 ? (
          <p className="empty-state">No related prompts published yet.</p>
        ) : (
          related.map((card) => <PromptCard key={card.id} card={card} />)
        )}
      </div>

      <GuideStrip heading="Related guides" guides={guides} />

      {prompt.articleHeading && (
        <div className="page-pad" style={{ paddingBottom: 32, maxWidth: 760 }}>
          <h2 style={{ fontSize: 28 }}>{prompt.articleHeading}</h2>
          {/* Written by admins only, and sanitised before it is stored (lib/admin/sanitize.ts). */}
          {prompt.articleHtml && <div className="article-body" dangerouslySetInnerHTML={{ __html: prompt.articleHtml }} />}
        </div>
      )}

      {prompt.faqs.length > 0 && (
        <div className="page-pad" style={{ paddingBottom: 40 }}>
          <FaqAccordion faqs={prompt.faqs} />
        </div>
      )}
    </>
  )
}
