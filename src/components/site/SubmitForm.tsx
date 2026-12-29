'use client'

import { useState } from 'react'
import { EMAIL_MAX, IMAGE_MAX_BYTES, PROMPT_MAX, TITLE_MAX } from '@/lib/forms/fields'
import { Honeypot } from './Honeypot'
import { useFormPost } from './useFormPost'

type Option = { id: number; name: string; slug: string }

export function SubmitForm({
  subjects,
  tools,
  styles,
}: {
  subjects: Option[]
  tools: Option[]
  styles: Option[]
}) {
  const [styleId, setStyleId] = useState<number | null>(null)
  const { pending, sent, error, submit } = useFormPost(
    '/api/forms/submit/',
    () => setStyleId(null),
    // Said here so a large file is not uploaded only to be refused.
    (data) => ((data.get('image') as File | null)?.size ?? 0) > IMAGE_MAX_BYTES ? 'The example image can be at most 5 MB.' : null,
  )

  return (
    <form method="post" className="form-stack" onSubmit={submit}>
      <Honeypot />
      <div className="field">
        <label htmlFor="submit-title">Title</label>
        <input id="submit-title" className="input" name="title" placeholder="Title of the prompt" maxLength={TITLE_MAX} required />
      </div>

      <div className="form-grid-2">
        <div className="field">
          <label htmlFor="submit-category">Category</label>
          <select id="submit-category" className="input" name="category" required defaultValue="">
            <option value="" disabled>
              Choose a category
            </option>
            {subjects.map((subject) => (
              <option key={subject.id} value={subject.id}>
                {subject.name}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="submit-tool">Tool it was tested on</label>
          <select id="submit-tool" className="input" name="tool" required defaultValue="">
            <option value="" disabled>
              Choose a tool
            </option>
            {tools.map((tool) => (
              <option key={tool.id} value={tool.id}>
                {tool.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="field">
        <label>Art style (optional)</label>
        <input type="hidden" name="style" value={styleId ?? ''} />
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 4 }}>
          {styles.length === 0 && <span className="tag tag-neutral">No art styles yet</span>}
          {styles.map((style) => {
            const active = styleId === style.id
            return (
              <button
                key={style.id}
                type="button"
                className="tag tag-neutral"
                onClick={() => setStyleId(active ? null : style.id)}
                style={{
                  cursor: 'pointer',
                  background: active ? 'var(--color-accent)' : 'var(--color-neutral-200)',
                  color: active ? 'var(--color-bg)' : 'var(--color-text)',
                  border: 0,
                }}
              >
                {style.name}
              </button>
            )
          })}
        </div>
      </div>

      <div className="field">
        <label htmlFor="submit-text">Prompt text</label>
        <textarea id="submit-text" className="input" name="prompt" rows={5} placeholder="Write the exact prompt, one step per line if it's a chain..." maxLength={PROMPT_MAX} required />
      </div>

      <div className="field">
        <label>Is this a prompt chain?</label>
        <div className="seg" style={{ width: 'fit-content' }}>
          <label className="seg-opt">
            <input type="radio" name="kind" value="single" defaultChecked />
            Single prompt
          </label>
          <label className="seg-opt">
            <input type="radio" name="kind" value="chain" />
            Chain (2+ steps)
          </label>
        </div>
      </div>

      <div className="field">
        <label htmlFor="submit-file">Example output</label>
        <input id="submit-file" className="input" type="file" name="image" accept="image/jpeg,image/png,image/webp" required />
        <span style={{ fontSize: 12, color: 'var(--color-neutral-700)' }}>JPG, PNG or WebP, 5 MB at most.</span>
      </div>

      <div className="field">
        <label htmlFor="submit-email">Your email (optional)</label>
        <input id="submit-email" className="input" type="email" name="email" placeholder="you@example.com" maxLength={EMAIL_MAX} />
        <span style={{ fontSize: 12, color: 'var(--color-neutral-700)' }}>Only if we may ask you about it. It is never shown on the site.</span>
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 8, gap: 16, flexWrap: 'wrap' }}>
        <span style={{ fontSize: 13, color: 'var(--color-neutral-700)' }}>Nothing is published until we approve it.</span>
        <button type="submit" className="btn btn-primary" style={{ padding: '13px 22px', fontSize: 15 }} disabled={pending}>
          {pending ? 'Sending…' : 'Submit prompt'}
        </button>
      </div>
      {error && (
        <p className="form-note" role="alert">
          {error}
        </p>
      )}
      {sent && (
        <p className="form-note" role="status">
          Your prompt has been received.
        </p>
      )}
    </form>
  )
}
