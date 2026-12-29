import type { Metadata } from 'next'
import { eq } from 'drizzle-orm'
import { getDb } from '@/db/client'
import { media } from '@/db/schema'
import { saveSiteSettingsAction } from '@/lib/admin/actions/records'
import { one, type SearchParams } from '@/lib/admin/http'
import { requireAdmin } from '@/lib/admin/session'
import { readSiteSettings } from '@/lib/admin/settings'
import { toCard } from '@/lib/media/library'
import { ImagePicker } from '@/components/dashboard/ImagePicker'
import { ActionForm, SavedNote, SubmitButton } from '@/components/dashboard/ui'

export const metadata: Metadata = { title: 'Site settings' }

async function image(id: number | null) {
  if (!id) return null
  const [row] = await getDb().select().from(media).where(eq(media.id, id))
  return row ? toCard(row) : null
}

export default async function SiteSettingsPage({ searchParams }: { searchParams: SearchParams }) {
  await requireAdmin()
  const params = await searchParams
  const settings = await readSiteSettings()
  const [logo, favicon] = await Promise.all([image(settings.logoMediaId), image(settings.faviconMediaId)])

  return (
    <>
      <header className="dash-pagehead">
        <div>
          <p className="dash-kicker">Settings</p>
          <h1>Site settings</h1>
          <p className="dash-lead">Logo and favicon shown across the public site. Leave a field empty to keep the text wordmark or the default icon.</p>
        </div>
      </header>
      <SavedNote saved={one(params.saved)} />
      <ActionForm action={saveSiteSettingsAction} className="dash-stack dash-panel" formKey={`${settings.logoMediaId}-${settings.faviconMediaId}`}>
        <ImagePicker
          name="logo"
          label="Logo"
          hint="Shown in the site header in place of the text wordmark."
          initial={logo}
        />
        <ImagePicker
          name="favicon"
          label="Favicon"
          hint="Browser tab icon. A square PNG works best."
          initial={favicon}
        />
        <SubmitButton>Save settings</SubmitButton>
      </ActionForm>
    </>
  )
}
