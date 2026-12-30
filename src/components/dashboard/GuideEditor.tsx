'use client'

import { useActionState, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { slugify } from '@/lib/slug'
import { saveGuideAction, type SaveGuideState } from '@/lib/admin/actions/guides'
import { searchPrompts } from '@/lib/admin/actions/prompts'
import type { Block, LoadedGuide } from '@/lib/admin/guides'
import { ImagePicker } from '@/components/dashboard/ImagePicker'
import { RichTextField } from '@/components/dashboard/RichTextField'
import type { UploadedMedia } from '@/components/dashboard/uploadMedia'

type PromptChoice = { id: number; title: string; status: string }
type EditorBlock =
  | { key: string; kind: 'text'; html: string }
  | { key: string; kind: 'table'; text: string }
  | { key: string; kind: 'prompt'; prompt: PromptChoice | null }
  | { key: string; kind: 'image'; first: UploadedMedia | null; second: UploadedMedia | null; caption: string; caption2: string }
type Change = Partial<{ html: string; text: string; prompt: PromptChoice | null; first: UploadedMedia | null; second: UploadedMedia | null; caption: string; caption2: string }>
type FaqRow = { key: string; question: string; answer: string }

export type EditorGuide = Omit<LoadedGuide, 'id' | 'publishedAt'> & { id?: number; publishedAt?: string | null }

const TABS = [
  { id: 'basics', label: 'Basics' },
  { id: 'body', label: 'Body' },
  { id: 'faq', label: 'FAQ' },
  { id: 'related', label: 'Related and SEO' },
] as const

type TabId = (typeof TABS)[number]['id']

const NAMES: Record<EditorBlock['kind'], string> = { text: 'Text', image: 'Image', prompt: 'Prompt card', table: 'Table' }

function key(): string {
  return Math.random().toString(36).slice(2, 10)
}

export function GuideEditor({
  guide,
  authors,
  others,
  saved,
}: {
  guide: EditorGuide
  authors: { id: number; name: string }[]
  /** Every other guide, for the related list. */
  others: { id: number; title: string; status: string }[]
  saved?: boolean
}) {
  const initial = guide.input
  const fileOf = (id: number | null) => guide.media.find((file) => file.id === id) ?? null
  const draftRef = useRef<HTMLButtonElement>(null)
  const publishRef = useRef<HTMLButtonElement>(null)
  const [tab, setTab] = useState<TabId>('basics')
  const [title, setTitle] = useState(initial.title)
  const [summary, setSummary] = useState(initial.summary)
  const [cover, setCover] = useState<UploadedMedia | null>(() => fileOf(initial.coverMediaId))
  const [author, setAuthor] = useState<number | null>(initial.authorId ?? (guide.id ? null : (authors[0]?.id ?? null)))
  const [testedOn, setTestedOn] = useState(initial.testedOn ?? '')
  const [blocks, setBlocks] = useState<EditorBlock[]>(() =>
    initial.blocks.map((block, index): EditorBlock => {
      // Saved rows are keyed by position, so the server and the browser render the same ids.
      const at = `saved-${index}`
      if (block.kind === 'text') return { key: at, kind: 'text', html: block.html }
      if (block.kind === 'table') return { key: at, kind: 'table', text: block.text }
      if (block.kind === 'prompt') return { key: at, kind: 'prompt', prompt: guide.prompts.find((item) => item.id === block.promptId) ?? null }
      return { key: at, kind: 'image', first: fileOf(block.mediaId), second: fileOf(block.media2Id), caption: block.caption, caption2: block.caption2 }
    }),
  )
  const [faqs, setFaqs] = useState<FaqRow[]>(() => initial.faqs.map((faq, index) => ({ ...faq, key: `saved-${index}` })))
  const [related, setRelated] = useState<number[]>(initial.relatedIds)
  const [seoTitle, setSeoTitle] = useState(initial.seoTitle)
  const [seoDescription, setSeoDescription] = useState(initial.seoDescription)
  const [intent, setIntent] = useState<'draft' | 'publish' | 'unpublish'>('draft')
  const [state, formAction, pending] = useActionState(saveGuideAction, {
    error: null,
    message: saved ? 'Saved.' : null,
    slug: guide.slug,
    status: guide.status,
  } satisfies SaveGuideState)

  const status = state.status ?? guide.status
  const slug = state.slug ?? guide.slug
  const live = status === 'published'
  // Once published, the address never changes; until then it follows the title.
  const slugFixed = Boolean(guide.publishedAt)
  const address = (slugFixed ? slug : slugify(title)) || ''

  // The whole form, as the server reads it (parseGuideInput).
  const payload = JSON.stringify({
    title,
    summary,
    coverMediaId: cover?.id ?? null,
    authorId: author,
    testedOn: testedOn || null,
    blocks: blocks.map((block): Block => {
      if (block.kind === 'text') return { kind: 'text', html: block.html }
      if (block.kind === 'table') return { kind: 'table', text: block.text }
      if (block.kind === 'prompt') return { kind: 'prompt', promptId: block.prompt?.id ?? null }
      return { kind: 'image', mediaId: block.first?.id ?? null, media2Id: block.second?.id ?? null, caption: block.caption, caption2: block.caption2 }
    }),
    faqs: faqs.map(({ question, answer }) => ({ question, answer })),
    relatedIds: related,
    seoTitle,
    seoDescription,
  })

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey)) return
      if (event.key.toLowerCase() === 's') {
        event.preventDefault()
        setIntent('draft')
        draftRef.current?.click()
      }
      if (event.key === 'Enter') {
        event.preventDefault()
        setIntent('publish')
        publishRef.current?.click()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const change = (blockKey: string, patch: Change) =>
    setBlocks((list) => list.map((block) => (block.key === blockKey ? ({ ...block, ...patch } as EditorBlock) : block)))

  const move = (index: number, by: -1 | 1) =>
    setBlocks((list) => {
      const next = [...list]
      const [block] = next.splice(index, 1)
      next.splice(index + by, 0, block)
      return next
    })

  const add = (kind: EditorBlock['kind']) => {
    const block: EditorBlock =
      kind === 'text'
        ? { key: key(), kind, html: '' }
        : kind === 'table'
          ? { key: key(), kind, text: '' }
          : kind === 'prompt'
            ? { key: key(), kind, prompt: null }
            : { key: key(), kind, first: null, second: null, caption: '', caption2: '' }
    setBlocks((list) => [...list, block])
  }

  return (
    <form
      action={formAction}
      className="dash-editor"
      // React would reset the fields after every submit, including a refused one.
      onReset={(event) => event.preventDefault()}
      // Enter in a one-line box must not save: on a published guide that changes the live page.
      onKeyDown={(event) => {
        if (event.key === 'Enter' && !event.ctrlKey && !event.metaKey && event.target instanceof HTMLInputElement) event.preventDefault()
      }}
    >
      <input type="hidden" name="payload" value={payload} />
      {guide.id ? <input type="hidden" name="id" value={guide.id} /> : null}

      <div className="dash-savebar">
        <div>
          <span className={live ? 'tag tag-accent' : 'tag tag-neutral'}>{live ? 'Published' : 'Draft'}</span>
          <span className="dash-mono">{address ? `/guides/${address}/` : 'address pending'}</span>
        </div>
        <div className="dash-inline">
          {guide.id ? (
            <a className="btn btn-secondary" href={`/admin/preview/guide/${guide.id}/`} target="_blank" rel="noreferrer">
              Preview
            </a>
          ) : null}
          {live && slug ? (
            <Link className="btn btn-secondary" href={`/guides/${slug}/`} target="_blank" prefetch={false}>
              View live
            </Link>
          ) : null}
          {guide.id && live ? (
            <button
              className="btn btn-secondary"
              type="submit"
              name="intent"
              value="unpublish"
              disabled={pending}
              onClick={(event) => {
                if (!window.confirm('Take this guide off the public site?')) return event.preventDefault()
                setIntent('unpublish')
              }}
            >
              {pending && intent === 'unpublish' ? 'Unpublishing…' : 'Unpublish'}
            </button>
          ) : null}
          <button ref={draftRef} className="btn btn-secondary" type="submit" name="intent" value="draft" disabled={pending} onClick={() => setIntent('draft')}>
            {pending && intent === 'draft' ? 'Saving…' : live ? 'Save changes' : 'Save draft'}
          </button>
          {live ? null : (
            <button className="btn btn-primary" type="submit" name="intent" value="publish" disabled={pending} onClick={() => setIntent('publish')}>
              {pending && intent === 'publish' ? 'Publishing…' : 'Publish'}
            </button>
          )}
          {/* Ctrl+Enter publishes, or saves a live guide, whichever buttons are showing. */}
          <button ref={publishRef} type="submit" name="intent" value="publish" hidden aria-hidden="true" tabIndex={-1} />
        </div>
      </div>
      <p className="dash-hint">
        {live ? 'This guide is live: saving changes the public page at once. ' : ''}
        Save with Ctrl+S or ⌘S. Publish with Ctrl+Enter or ⌘Enter. Preview shows the last saved version.
      </p>
      {state.error ? (
        <p className="dash-error" role="alert">
          {state.error}
        </p>
      ) : null}
      {state.message ? (
        <p className="dash-banner" role="status">
          {state.message}
        </p>
      ) : null}

      <div className="dash-tabs" role="tablist" aria-label="Guide sections">
        {TABS.map((item, index) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            id={`tab-${item.id}`}
            aria-selected={tab === item.id}
            aria-controls={`panel-${item.id}`}
            className={tab === item.id ? 'is-on' : undefined}
            onClick={() => setTab(item.id)}
            onKeyDown={(event) => {
              const by = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0
              if (!by) return
              event.preventDefault()
              setTab(TABS[(index + by + TABS.length) % TABS.length].id)
            }}
          >
            {item.label}
          </button>
        ))}
      </div>

      <section role="tabpanel" id="panel-basics" aria-labelledby="tab-basics" hidden={tab !== 'basics'}>
        <div className="dash-split">
          <div className="dash-stack">
            <div className="field">
              <label htmlFor="guide-title">Title</label>
              <input id="guide-title" className="input" value={title} onChange={(event) => setTitle(event.target.value)} required />
              <p className="dash-hint">{slugFixed ? 'The address is fixed, because this guide has been published.' : 'The address follows the title until first publish.'}</p>
            </div>
            <div className="field">
              <label htmlFor="guide-summary">Summary</label>
              <textarea id="guide-summary" className="input" value={summary} onChange={(event) => setSummary(event.target.value)} />
              <p className="dash-hint">One or two sentences: shown under the title, on guide cards and in search results.</p>
            </div>
            <div className="field">
              <label htmlFor="guide-author">Author</label>
              <select id="guide-author" className="input" value={author ?? ''} onChange={(event) => setAuthor(event.target.value ? Number(event.target.value) : null)}>
                <option value="">Choose an author</option>
                {authors.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
              <p className="dash-hint">
                <Link href="/admin/authors/">Manage authors</Link>
              </p>
            </div>
            <div className="field">
              <label htmlFor="guide-tested">Tested on</label>
              <input id="guide-tested" className="input" type="date" value={testedOn} onChange={(event) => setTestedOn(event.target.value)} />
              <p className="dash-hint">The day you last tried this advice. Leave empty to show no date.</p>
            </div>
          </div>
          <div className="dash-stack">
            <ImagePicker label="Cover image" hint="Required to publish. Also the picture shown when the guide is shared." initial={cover} onChange={(value) => setCover(value.preview)} />
          </div>
        </div>
      </section>

      <section role="tabpanel" id="panel-body" aria-labelledby="tab-body" hidden={tab !== 'body'}>
        <div className="dash-stack">
          {blocks.map((block, index) => (
            <fieldset className="dash-stack" key={block.key}>
              <legend>
                {index + 1}. {NAMES[block.kind]}
              </legend>
              <div className="dash-inline">
                <button type="button" className="btn btn-secondary" disabled={index === 0} onClick={() => move(index, -1)}>
                  Move up
                </button>
                <button type="button" className="btn btn-secondary" disabled={index === blocks.length - 1} onClick={() => move(index, 1)}>
                  Move down
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => {
                    if (window.confirm(`Remove block ${index + 1}?`)) setBlocks((list) => list.filter((item) => item.key !== block.key))
                  }}
                >
                  Remove
                </button>
              </div>

              {block.kind === 'text' ? <RichTextField label={`Text of block ${index + 1}`} html={block.html} onHtml={(html) => change(block.key, { html })} /> : null}

              {block.kind === 'table' ? (
                <div className="field">
                  <label htmlFor={`table-${block.key}`}>Rows</label>
                  <textarea id={`table-${block.key}`} className="input dash-tall" value={block.text} onChange={(event) => change(block.key, { text: event.target.value })} />
                  <p className="dash-hint">One row per line, cells separated by |. The first line is the heading row.</p>
                </div>
              ) : null}

              {block.kind === 'prompt' ? <PromptPicker id={block.key} prompt={block.prompt} onChange={(prompt) => change(block.key, { prompt })} /> : null}

              {block.kind === 'image' ? (
                <div className="dash-split">
                  <div className="dash-stack">
                    <ImagePicker label="Image" initial={block.first} onChange={(value) => change(block.key, { first: value.preview })} />
                    <div className="field">
                      <label htmlFor={`caption-${block.key}`}>Caption</label>
                      <input id={`caption-${block.key}`} className="input" value={block.caption} onChange={(event) => change(block.key, { caption: event.target.value })} />
                    </div>
                  </div>
                  <div className="dash-stack">
                    <ImagePicker label="Second image (optional)" hint="Shown beside the first, for before and after." initial={block.second} onChange={(value) => change(block.key, { second: value.preview })} />
                    <div className="field">
                      <label htmlFor={`caption2-${block.key}`}>Second caption</label>
                      <input id={`caption2-${block.key}`} className="input" value={block.caption2} onChange={(event) => change(block.key, { caption2: event.target.value })} />
                    </div>
                  </div>
                </div>
              ) : null}
            </fieldset>
          ))}
          <div className="dash-inline">
            {(Object.keys(NAMES) as EditorBlock['kind'][]).map((kind) => (
              <button key={kind} type="button" className="btn btn-secondary" onClick={() => add(kind)}>
                Add {NAMES[kind].toLowerCase()}
              </button>
            ))}
          </div>
        </div>
      </section>

      <section role="tabpanel" id="panel-faq" aria-labelledby="tab-faq" hidden={tab !== 'faq'}>
        <div className="dash-stack">
          <p className="dash-hint">Shown at the end of the guide and published as FAQ data.</p>
          {faqs.map((faq, index) => (
            <div className="dash-split" key={faq.key}>
              <div className="field">
                <label htmlFor={`question-${faq.key}`}>Question {index + 1}</label>
                <input id={`question-${faq.key}`} className="input" value={faq.question} onChange={(event) => setFaqs(faqs.map((item) => (item.key === faq.key ? { ...item, question: event.target.value } : item)))} />
              </div>
              <div className="dash-stack">
                <div className="field">
                  <label htmlFor={`answer-${faq.key}`}>Answer {index + 1}</label>
                  <textarea id={`answer-${faq.key}`} className="input" value={faq.answer} onChange={(event) => setFaqs(faqs.map((item) => (item.key === faq.key ? { ...item, answer: event.target.value } : item)))} />
                </div>
                <button type="button" className="btn btn-secondary" onClick={() => setFaqs(faqs.filter((item) => item.key !== faq.key))}>
                  Remove
                </button>
              </div>
            </div>
          ))}
          <button type="button" className="btn btn-secondary" onClick={() => setFaqs([...faqs, { key: key(), question: '', answer: '' }])}>
            Add question
          </button>
        </div>
      </section>

      <section role="tabpanel" id="panel-related" aria-labelledby="tab-related" hidden={tab !== 'related'}>
        <div className="dash-stack">
          <fieldset className="dash-stack">
            <legend>Related guides</legend>
            <p className="dash-hint">Shown under this guide, in this order. Drafts appear once they are published.</p>
            {related.map((id) => {
              const other = others.find((item) => item.id === id)
              return (
                <div className="dash-inline" key={id}>
                  <span>
                    {other?.title ?? `Guide ${id}`}
                    {other?.status === 'draft' ? ' (draft)' : ''}
                  </span>
                  <button type="button" className="btn btn-secondary" onClick={() => setRelated(related.filter((item) => item !== id))}>
                    Remove
                  </button>
                </div>
              )
            })}
            <select className="input" aria-label="Add a related guide" value="" onChange={(event) => event.target.value && setRelated([...related, Number(event.target.value)])}>
              <option value="">Add a related guide…</option>
              {others
                .filter((item) => !related.includes(item.id))
                .map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.title}
                    {item.status === 'draft' ? ' (draft)' : ''}
                  </option>
                ))}
            </select>
          </fieldset>
          <div className="field">
            <label htmlFor="guide-seo-title">Search title</label>
            <input id="guide-seo-title" className="input" maxLength={60} value={seoTitle} onChange={(event) => setSeoTitle(event.target.value)} />
            <p className="dash-hint">Leave empty to use the title. {seoTitle.length}/60</p>
          </div>
          <div className="field">
            <label htmlFor="guide-seo-description">Search description</label>
            <textarea id="guide-seo-description" className="input" maxLength={160} value={seoDescription} onChange={(event) => setSeoDescription(event.target.value)} />
            <p className="dash-hint">Leave empty to use the summary. {seoDescription.length}/160</p>
          </div>
        </div>
      </section>
    </form>
  )
}

function PromptPicker({ id, prompt, onChange }: { id: string; prompt: PromptChoice | null; onChange: (prompt: PromptChoice | null) => void }) {
  const [query, setQuery] = useState('')
  const [hits, setHits] = useState<PromptChoice[]>([])

  useEffect(() => {
    let cancelled = false
    const handle = window.setTimeout(() => {
      if (!query.trim()) return setHits([])
      searchPrompts(query)
        .then((found) => {
          if (!cancelled) setHits(found)
        })
        .catch(() => {
          if (!cancelled) setHits([])
        })
    }, 200)
    return () => {
      cancelled = true
      window.clearTimeout(handle)
    }
  }, [query])

  if (prompt) {
    return (
      <div className="dash-inline">
        <strong>{prompt.title}</strong>
        {prompt.status === 'published' ? null : <span className="dash-hint">Draft: left out of the public page until it is published.</span>}
        <button type="button" className="btn btn-secondary" onClick={() => onChange(null)}>
          Change
        </button>
      </div>
    )
  }
  return (
    <div className="field">
      <label htmlFor={`prompt-search-${id}`}>Find a prompt</label>
      <input id={`prompt-search-${id}`} className="input" value={query} placeholder="Type part of its title" onChange={(event) => setQuery(event.target.value)} />
      <div className="dash-inline">
        {hits.map((hit) => (
          <button key={hit.id} type="button" className="btn btn-secondary" onClick={() => onChange(hit)}>
            {hit.title}
            {hit.status === 'published' ? '' : ' (draft)'}
          </button>
        ))}
      </div>
    </div>
  )
}
