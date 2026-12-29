/** The two single-row settings tables. */
import { eq } from 'drizzle-orm'
import { getDb } from '@/db/client'
import { adSettings, siteSettings } from '@/db/schema'

export async function readSiteSettings(): Promise<{ logoMediaId: number | null; faviconMediaId: number | null }> {
  const [row] = await getDb().select().from(siteSettings).where(eq(siteSettings.id, 1))
  return { logoMediaId: row?.logoMediaId ?? null, faviconMediaId: row?.faviconMediaId ?? null }
}

export async function saveSiteSettings(values: { logoMediaId: number | null; faviconMediaId: number | null }): Promise<void> {
  const data = { ...values, updatedAt: new Date() }
  await getDb().insert(siteSettings).values({ id: 1, ...data }).onConflictDoUpdate({ target: siteSettings.id, set: data })
}

export async function saveAdSettings(values: { enabled: boolean; leaderboardCode: string; inContentCode: string; sidebarCode: string }): Promise<void> {
  const data = {
    enabled: values.enabled,
    leaderboardCode: values.leaderboardCode || null,
    inContentCode: values.inContentCode || null,
    sidebarCode: values.sidebarCode || null,
    updatedAt: new Date(),
  }
  await getDb().insert(adSettings).values({ id: 1, ...data }).onConflictDoUpdate({ target: adSettings.id, set: data })
}
