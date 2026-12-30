import Image from 'next/image'
import Link from 'next/link'
import { Breadcrumbs } from '@/components/Breadcrumbs'
import { FaqAccordion } from '@/components/FaqAccordion'
import { CopyTextButton } from '@/components/site/CopyTextButton'
import { GuideStrip } from '@/components/site/GuideStrip'
import type { MediaRecord, PromptRecord } from '@/lib/content/types'
import type { Guide, GuideBlock } from '@/lib/guides'
import { exampleMedia, promptCopyText } from '@/lib/promptView'

export function formatDay(value: string): string {
  return new Date(value).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' })
}

function Picture({ media, alt, sizes, priority }: { media: MediaRecord; alt: string; sizes: string; priority?: boolean }) {
  const sized = media.card ?? media
  return <Image src={sized.url} alt={media.alt || alt} width={sized.width || 800} height={sized.height || 1000} sizes={sizes} priority={priority} />
}

function PromptBlock({ prompt }: { prompt: PromptRecord }) {
  const href = `/${prompt.category.slug}/${prompt.style.slug}/${prompt.slug}/`
  const media = exampleMedia(prompt)
  const text = promptCopyText(prompt)
  return (
    <aside className="guide-prompt">
      {media && (
        <Link href={href} className="guide-prompt-image">
          <Picture media={media} alt={prompt.title} sizes="(max-width: 800px) 100vw, 220px" />
        </Link>
      )}
      <div className="guide-prompt-body">
        <span className="guide-kicker">Prompt</span>
        <Link href={href} className="guide-prompt-title">
          {prompt.title}
        </Link>
        <p className="guide-prompt-text">{text}</p>
        <CopyTextButton text={text} label={prompt.usesSteps ? 'Copy full chain' : 'Copy prompt'} />
      </div>
    </aside>
  )
}

function Block({ block, title }: { block: GuideBlock; title: string }) {
  if (block.kind === 'text') {
    // Written by admins only, and sanitised before it is stored (lib/admin/sanitize.ts).
    return <div className="article-body" dangerouslySetInnerHTML={{ __html: block.html }} />
  }
  if (block.kind === 'prompt') return <PromptBlock prompt={block.prompt} />
  if (block.kind === 'image') {
    return (
      <div className={block.images.length > 1 ? 'guide-images guide-images-pair' : 'guide-images'}>
        {block.images.map(({ media, caption }, index) => (
          <figure key={index}>
            <Picture media={media} alt={caption || title} sizes="(max-width: 800px) 100vw, 760px" />
            {caption && <figcaption>{caption}</figcaption>}
          </figure>
        ))}
      </div>
    )
  }
  const [head, ...rows] = block.rows
  return (
    <div className="guide-table">
      <table>
        <thead>
          <tr>
            {head?.map((cell, index) => (
              <th key={index} scope="col">
                {cell}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={index}>
              {row.map((cell, column) => (
                <td key={column}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** A guide's page. The public route and the admin's draft preview both render this. */
export function GuideView({ guide }: { guide: Guide }) {
  const { author } = guide
  return (
    <>
      <article className="page-pad guide">
        <Breadcrumbs
          crumbs={[
            { label: 'Home', href: '/' },
            { label: 'Guides', href: '/guides/' },
            { label: guide.title, href: `/guides/${guide.slug}/` },
          ]}
        />
        <h1>{guide.title}</h1>
        <p className="guide-summary">{guide.summary}</p>
        <p className="guide-byline">
          {author && (
            <span>
              By <Link href={`/authors/${author.slug}/`}>{author.name}</Link>
            </span>
          )}
          <span>Updated {formatDay(guide.updatedAt)}</span>
          {guide.testedOn && <span>Tested {formatDay(guide.testedOn)}</span>}
        </p>
        {guide.cover && (
          <div className="guide-cover">
            <Picture media={guide.cover} alt={guide.title} sizes="(max-width: 800px) 100vw, 760px" priority />
          </div>
        )}
        {guide.blocks.map((block, index) => (
          <Block key={index} block={block} title={guide.title} />
        ))}
        {guide.faqs.length > 0 && <FaqAccordion faqs={guide.faqs} />}
        {author && (
          <div className="guide-author">
            {author.avatar && <Picture media={author.avatar} alt={author.name} sizes="80px" />}
            <div>
              <span className="guide-kicker">Written by</span>
              <Link href={`/authors/${author.slug}/`} className="guide-prompt-title">
                {author.name}
              </Link>
              {author.bio && <p>{author.bio}</p>}
            </div>
          </div>
        )}
      </article>
      <GuideStrip heading="Related guides" guides={guide.related} />
    </>
  )
}
