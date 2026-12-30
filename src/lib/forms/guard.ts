/**
 * What stands between a public form and the database: honeypot, pace, lengths,
 * body size and a per-address limit. No Next imports, so tests can call it.
 */
import { createHmac } from 'node:crypto'
import { and, count, eq, gt, isNotNull, lt, sql } from 'drizzle-orm'
import { getDb } from '@/db/client'
import { contactMessages, promptSubmissions } from '@/db/schema'
import { sessionSecret } from '@/lib/admin/cookie'
import { isPlainEmail } from '@/lib/email'
import { cleanText } from '@/lib/text'
import { EMAIL_MAX, HONEYPOT } from './fields'

/** An error whose message is meant to be shown to the visitor. */
export class FormError extends Error {}

export type Fields = Record<string, string | undefined>

const MIN_FILL_MS = 3000
const PER_HOUR = 5
const HOUR = 60 * 60_000

/** Only a script fills the hidden field. Callers answer "sent" and store nothing. */
export const isBot = (fields: Fields) => Boolean(fields[HONEYPOT])

export function checkPace(fields: Fields): void {
  if (!(Number(fields.elapsed) >= MIN_FILL_MS)) throw new FormError('That was quick. Wait a moment, then send it again.')
}

export function required(fields: Fields, name: string, max: number, label: string): string {
  const value = cleanText(fields[name] ?? '').trim()
  if (!value) throw new FormError(`Add ${label}.`)
  if (value.length > max) throw new FormError(`Shorten ${label}: ${max} characters at most.`)
  return value
}

export function emailAddress(value: string): string {
  if (value.length > EMAIL_MAX || !isPlainEmail(value)) throw new FormError('That email address does not look right.')
  return value
}

/** Keyed, so the stored value cannot be turned back into an address by trying them all. */
export const hashAddress = (address: string) => createHmac('sha256', sessionSecret()).update(`form:${address}`).digest('base64url')

type Inbox = typeof contactMessages | typeof promptSubmissions
type Tx = Pick<ReturnType<typeof getDb>, 'select' | 'execute'>

export async function checkQuota(db: Tx, table: Inbox, ipHash: string, now: Date): Promise<void> {
  const t = table as typeof contactMessages
  const [{ n }] = await db.select({ n: count() }).from(t).where(and(eq(t.ipHash, ipHash), gt(t.createdAt, new Date(now.getTime() - HOUR))))
  if (n >= PER_HOUR) throw new FormError('You have sent several already. Please try again later.')
}

/** Holds other requests from the same address until this transaction ends, so the count holds. */
export async function claimQuota(tx: Tx, table: Inbox, ipHash: string, now: Date): Promise<void> {
  await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${ipHash}, 0))`)
  await checkQuota(tx, table, ipHash, now)
}

/** The scrambled address is only needed for the limit, so it is not kept. */
export async function clearOldAddresses(now = new Date()): Promise<void> {
  const before = new Date(now.getTime() - 24 * HOUR)
  for (const table of [contactMessages, promptSubmissions]) {
    const t = table as typeof contactMessages
    await getDb().update(t).set({ ipHash: null }).where(and(isNotNull(t.ipHash), lt(t.createdAt, before)))
  }
}

/** The posted form, reading no more than `maxBytes` whatever the request claims about its size. */
export async function readForm(request: Request, maxBytes: number): Promise<FormData> {
  const chunks: Uint8Array[] = []
  let size = 0
  for await (const chunk of (request.body ?? []) as AsyncIterable<Uint8Array>) {
    size += chunk.length
    if (size > maxBytes) throw new FormError('That is too large to send.')
    chunks.push(chunk)
  }
  const type = request.headers.get('content-type') ?? ''
  try {
    return await new Response(Buffer.concat(chunks), { headers: { 'content-type': type } }).formData()
  } catch {
    throw new FormError('The form could not be read. Reload the page and try again.')
  }
}
