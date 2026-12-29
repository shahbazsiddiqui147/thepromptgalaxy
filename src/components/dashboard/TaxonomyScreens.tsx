import Link from 'next/link'
import { notFound } from 'next/navigation'
import { deleteTaxonomy, saveTaxonomy } from '@/lib/admin/actions/records'
import { one, type SearchParams } from '@/lib/admin/http'
import { requireAdmin } from '@/lib/admin/session'
import * as taxonomy from '@/lib/admin/taxonomy'
import type { TaxonomyKind, TaxonomyRecord } from '@/lib/admin/taxonomy'
import { getDb } from '@/db/client'
import { media } from '@/db/schema'
import { eq } from 'drizzle-orm'
import { toCard } from '@/lib/media/library'
import { ImagePicker } from '@/components/dashboard/ImagePicker'
import { StringList } from '@/components/dashboard/fields'
import { ActionForm, ConfirmForm, SavedNote, SubmitButton } from '@/components/dashboard/ui'
import type { UploadedMedia } from '@/components/dashboard/uploadMedia'

const META: Record<TaxonomyKind, { title: string; singular: string; hint: string }> = {
  subjects: { title: 'Subjects', singular: 'Subject', hint: 'Name, description, color, order, and icon.' },
  'art-styles': { title: 'Art styles', singular: 'Art style', hint: 'Name, color, order, and the helps/hurts word lists.' },
  tools: { title: 'Tools', singular: 'Tool', hint: 'Name, vendor, capabilities, and whether the tool is still active.' },
  'content-types': { title: 'Content types', singular: 'Content type', hint: 'Name, order, and whether prompts of this type use steps.' },
}

async function iconOf(id: number | null): Promise<UploadedMedia | null> {
  if (!id) return null
  const [row] = await getDb().select().from(media).where(eq(media.id, id))
  return row ? toCard(row) : null
}

export async function TaxonomyList({ kind, searchParams }: { kind: TaxonomyKind; searchParams: SearchParams }) {
  const meta = META[kind]
  const params = await searchParams
  await requireAdmin()
  const rows = await taxonomy.list(kind)
  const href = `/admin/${kind}/`

  return (
    <>
      <header className="dash-pagehead">
        <div>
          <p className="dash-kicker">Taxonomy</p>
          <h1>{meta.title}</h1>
          <p className="dash-lead">{meta.hint}</p>
        </div>
        <Link className="btn btn-primary" href={`${href}new/`}>
          New {meta.singular.toLowerCase()}
        </Link>
      </header>
      <SavedNote deleted={one(params.deleted)} />
      <div className="dash-table-wrap">
        <table className="dash-table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Slug</th>
              <th>Order</th>
              <th>Prompts</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={4}>Nothing here yet.</td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr key={row.id}>
                  <td data-label="Name">
                    <Link href={`${href}${row.id}/`}>{row.name}</Link>
                  </td>
                  <td data-label="Slug">{row.slug}</td>
                  <td data-label="Order">{row.sortOrder}</td>
                  <td data-label="Prompts">{row.promptCount}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </>
  )
}

export async function TaxonomyEditor({ kind, id, searchParams }: { kind: TaxonomyKind; id?: number; searchParams: SearchParams }) {
  const meta = META[kind]
  const params = await searchParams
  await requireAdmin()
  const doc = id ? ((await taxonomy.get(kind, id)) ?? notFound()) : null
  const icon = kind === 'subjects' ? await iconOf(doc?.iconMediaId ?? null) : null

  return (
    <>
      <header className="dash-pagehead">
        <div>
          <p className="dash-kicker">{meta.title}</p>
          <h1>{doc ? doc.name : `New ${meta.singular.toLowerCase()}`}</h1>
          {doc ? <p className="dash-lead">Slug: {doc.slug}</p> : null}
        </div>
        <Link href={`/admin/${kind}/`}>All {meta.title.toLowerCase()}</Link>
      </header>
      <SavedNote saved={one(params.saved)} />
      <ActionForm action={saveTaxonomy} className="dash-stack dash-panel" formKey={doc ? `${doc.id}-${doc.slug}` : 'new'}>
        <input type="hidden" name="kind" value={kind} />
        {doc ? <input type="hidden" name="id" value={doc.id} /> : null}
        <div className="field">
          <label htmlFor="tax-name">Name</label>
          <input id="tax-name" className="input" name="name" defaultValue={doc?.name ?? ''} required />
          <p className="dash-hint">
            {doc?.slugLocked
              ? 'A published prompt uses this, so its address stays the same when you rename it.'
              : 'The slug follows this name until a published prompt uses it.'}
          </p>
        </div>
        {kind === 'subjects' ? <SubjectFields doc={doc} icon={icon} /> : null}
        {kind === 'art-styles' ? <StyleFields doc={doc} /> : null}
        {kind === 'tools' ? <ToolFields doc={doc} /> : null}
        {kind === 'content-types' ? <TypeFields doc={doc} /> : null}
        <div className="dash-inline">
          <SubmitButton>Save</SubmitButton>
        </div>
      </ActionForm>
      {doc ? (
        <div style={{ marginTop: 16 }}>
          <ConfirmForm action={deleteTaxonomy} message={`Delete ${doc.name}?`} label="Delete" hidden={{ kind, id: String(doc.id) }} />
        </div>
      ) : null}
    </>
  )
}

function SubjectFields({ doc, icon }: { doc: TaxonomyRecord | null; icon: UploadedMedia | null }) {
  return (
    <>
      <div className="field">
        <label htmlFor="tax-description">Description</label>
        <textarea id="tax-description" className="input" name="description" defaultValue={doc?.description ?? ''} />
      </div>
      <div className="dash-split">
        <div className="field">
          <label htmlFor="tax-color">Color</label>
          <input id="tax-color" className="input" name="colorHex" defaultValue={doc?.colorHex ?? ''} placeholder="#C9A227" />
        </div>
        <div className="field">
          <label htmlFor="tax-order">Sort order</label>
          <input id="tax-order" className="input" name="sortOrder" type="number" defaultValue={doc?.sortOrder ?? 0} />
        </div>
      </div>
      <ImagePicker label="Icon" hint="Optional. Shown with the subject." name="icon" initial={icon} />
    </>
  )
}

function StyleFields({ doc }: { doc: TaxonomyRecord | null }) {
  return (
    <>
      <div className="dash-split">
        <div className="field">
          <label htmlFor="style-color">Color</label>
          <input id="style-color" className="input" name="colorHex" defaultValue={doc?.colorHex ?? ''} placeholder="#C9A227" />
        </div>
        <div className="field">
          <label htmlFor="style-order">Sort order</label>
          <input id="style-order" className="input" name="sortOrder" type="number" defaultValue={doc?.sortOrder ?? 0} />
        </div>
      </div>
      <StringList name="helps" label="Helps" hint="Words that work well for this style." initial={doc?.helps ?? []} />
      <StringList name="hurts" label="Hurts" hint="Words that fight this style." initial={doc?.hurts ?? []} />
    </>
  )
}

function ToolFields({ doc }: { doc: TaxonomyRecord | null }) {
  return (
    <>
      <div className="dash-split">
        <div className="field">
          <label htmlFor="tool-vendor">Vendor</label>
          <input id="tool-vendor" className="input" name="vendor" defaultValue={doc?.vendor ?? ''} placeholder="OpenAI, Google…" />
        </div>
        <div className="field">
          <label htmlFor="tool-order">Sort order</label>
          <input id="tool-order" className="input" name="sortOrder" type="number" defaultValue={doc?.sortOrder ?? 0} />
        </div>
      </div>
      <label className="dash-check">
        <input type="checkbox" name="supportsReferenceImage" defaultChecked={doc?.supportsReferenceImage ?? true} />
        Supports a reference image
      </label>
      <label className="dash-check">
        <input type="checkbox" name="supportsChains" defaultChecked={Boolean(doc?.supportsChains)} />
        Supports chains
      </label>
      <label className="dash-check">
        <input type="checkbox" name="active" defaultChecked={doc?.active ?? true} />
        Active in filters
      </label>
    </>
  )
}

function TypeFields({ doc }: { doc: TaxonomyRecord | null }) {
  return (
    <>
      <div className="field">
        <label htmlFor="type-order">Sort order</label>
        <input id="type-order" className="input" name="sortOrder" type="number" defaultValue={doc?.sortOrder ?? 0} />
      </div>
      <label className="dash-check">
        <input type="checkbox" name="usesSteps" defaultChecked={Boolean(doc?.usesSteps)} />
        Uses the ordered steps list instead of a single prompt
      </label>
    </>
  )
}
