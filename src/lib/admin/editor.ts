/** The choices the prompt editor offers. */
import 'server-only'

import { asc } from 'drizzle-orm'
import { getDb } from '@/db/client'
import { categories, contentTypes, styles, tools } from '@/db/schema'
import { listUsers } from './people'

export async function editorChoices() {
  const db = getDb()
  const [subjects, artStyles, toolRows, types, users] = await Promise.all([
    db.select().from(categories).orderBy(asc(categories.sortOrder), asc(categories.id)),
    db.select().from(styles).orderBy(asc(styles.sortOrder), asc(styles.id)),
    db.select().from(tools).orderBy(asc(tools.sortOrder), asc(tools.id)),
    db.select().from(contentTypes).orderBy(asc(contentTypes.sortOrder), asc(contentTypes.id)),
    listUsers(),
  ])
  const coloured = (row: { id: number; name: string; slug: string | null; colorHex: string | null }) => ({ id: row.id, label: row.name, slug: row.slug, color: row.colorHex })
  return {
    subjects: subjects.map(coloured),
    artStyles: artStyles.map(coloured),
    tools: toolRows.map((row) => ({ id: row.id, label: row.vendor ? `${row.name} · ${row.vendor}` : row.name })),
    contentTypes: types.map((row) => ({ id: row.id, label: row.name, usesSteps: Boolean(row.usesSteps) })),
    verifiers: users.map((user) => ({ id: user.id, label: user.name || user.email })),
  }
}
