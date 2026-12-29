/** A message from the contact form, into the admin inbox. No email is sent. */
import { getDb } from '@/db/client'
import { contactMessages } from '@/db/schema'
import { MESSAGE_MAX, NAME_MAX, REASONS } from './fields'
import { checkPace, claimQuota, clearOldAddresses, emailAddress, FormError, hashAddress, isBot, required, type Fields } from './guard'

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
    await tx.insert(contactMessages).values({ name, email, reason, message, ipHash, createdAt: now })
  })
  await clearOldAddresses(now)
}
