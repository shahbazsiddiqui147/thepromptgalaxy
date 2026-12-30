import type { Metadata } from 'next'
import { deleteAuthorAction, saveAuthorAction } from '@/lib/admin/actions/guides'
import { listAuthors, type AuthorListItem } from '@/lib/admin/guides'
import { one, type SearchParams } from '@/lib/admin/http'
import { requireAdmin } from '@/lib/admin/session'
import { ImagePicker } from '@/components/dashboard/ImagePicker'
import { ActionForm, ConfirmForm, Field, SavedNote, SubmitButton } from '@/components/dashboard/ui'

export const metadata: Metadata = { title: 'Authors' }

function AuthorForm({ author }: { author?: AuthorListItem }) {
  const prefix = author ? `author-${author.id}` : 'author-new'
  return (
    <ActionForm action={saveAuthorAction} className="dash-stack" clearWhenDone={!author}>
      {author ? <input type="hidden" name="id" value={author.id} /> : null}
      <Field label="Name" htmlFor={`${prefix}-name`}>
        <input id={`${prefix}-name`} className="input" name="name" defaultValue={author?.name} required />
      </Field>
      <Field label="Short bio" htmlFor={`${prefix}-bio`} hint="Shown under each guide and on the author page.">
        <textarea id={`${prefix}-bio`} className="input" name="bio" defaultValue={author?.bio} maxLength={600} />
      </Field>
      <ImagePicker name="avatarMediaId" label="Picture (optional)" initial={author?.avatar ?? null} />
      <SubmitButton>{author ? 'Save author' : 'Add author'}</SubmitButton>
    </ActionForm>
  )
}

export default async function AuthorsPage({ searchParams }: { searchParams: SearchParams }) {
  await requireAdmin()
  const [params, authors] = await Promise.all([searchParams, listAuthors()])

  return (
    <>
      <header className="dash-pagehead">
        <div>
          <p className="dash-kicker">Content</p>
          <h1>Authors</h1>
          <p className="dash-lead">The people named on guides. Each gets a public page once they have a published guide.</p>
        </div>
      </header>
      <SavedNote deleted={one(params.deleted)} />
      {authors.map((author) => (
        <details key={author.id} className="dash-details" open={authors.length === 1}>
          <summary>
            {author.name} · /authors/{author.slug}/ · {author.guideCount} guide{author.guideCount === 1 ? '' : 's'}
          </summary>
          <div className="dash-stack">
            <AuthorForm author={author} />
            <ConfirmForm action={deleteAuthorAction} message={`Delete ${author.name}?`} label="Delete author" hidden={{ id: String(author.id) }} />
          </div>
        </details>
      ))}
      <details className="dash-details" open={authors.length === 0}>
        <summary>Add an author</summary>
        <div className="dash-stack">
          <AuthorForm />
        </div>
      </details>
    </>
  )
}
