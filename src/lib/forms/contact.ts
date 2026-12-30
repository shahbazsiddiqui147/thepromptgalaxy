/** A message from the contact form, into the admin inbox. No email is sent. */
import { count, eq } from 'drizzle-orm'
import { getDb } from '@/db/client'
import { contactMessages } from '@/db/schema'
import { MESSAGE_MAX, NAME_MAX, REASONS } from './fields'
import { checkPace, claimQuota, clearOldAddresses, emailAddress, FormError, hashAddress, isBot, required, type Fields } from './guard'

/** A ceiling on what strangers can pile up, however many addresses they use. */
const MAX_UNREAD = 500

export async function receiveContact(fields: Fields, address: string, now = new Date()): Promise<void> {
  if (isBot(fields)) return
  checkPace(fields)
  const name = required(fields, 'name', NAME_MAX, 'your name')
  const email = emailAddress((fields.email ?? '').trim())
  const reason = fields.reason ?? ''
  if (!(REASONS as readonly string[]).includes(reason)) throw new FormError('Choose a reason from the list.')
  const message = required(fields, 'message', MESSAGE_MAX, 'your message')

  const ipHash = hashAddress(address)
  await getDb().transaction(async (tx) => {
    await claimQuota(tx, contactMessages, ipHash, now)
    const [{ unread }] = await tx.select({ unread: count() }).from(contactMessages).where(eq(contactMessages.state, 'new'))
    if (unread >= MAX_UNREAD) throw new FormError('We are not taking messages just now. Please try again later.')
    await tx.insert(contactMessages).values({ name, email, reason, message, ipHash, createdAt: now })
  })
  await clearOldAddresses(now)
}
